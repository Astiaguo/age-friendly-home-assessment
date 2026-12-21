import base64
from io import BytesIO

from PIL import Image, ImageFilter, ImageStat


def inspect_image(encoded):
    checks = {}

    def check(name, passed):
        checks[name] = bool(passed)
        return checks[name]

    try:
        with Image.open(BytesIO(base64.b64decode(encoded, validate=True))) as im:
            if not check(
                "size", im.width * im.height <= 16000000 and min(im.size) >= 32
            ):
                return None, "图片尺寸不合适，请重拍或选择清晰的原图。", checks
            im.thumbnail((1280, 1280))
            gray = im.convert("L")
            stats = ImageStat.Stat(gray)
            mean = stats.mean[0]
            width, height = gray.size
            center = gray.crop(
                (width // 4, height // 4, width * 3 // 4, height * 3 // 4)
            )
            # A dark central subject against a large clipped background.
            glare = (
                ImageStat.Stat(center).mean[0] < 55
                and sum(gray.histogram()[245:]) > width * height * 0.22
            )
            edges = gray.filter(ImageFilter.FIND_EDGES).crop(
                (1, 1, width - 1, height - 1)
            )
            check("exposure", 35 <= mean <= 225)
            check("backlight", not glare)
            check(
                "clarity",
                stats.stddev[0] >= 15 and ImageStat.Stat(edges).stddev[0] >= 8,
            )
            if not checks["exposure"]:
                return (
                    None,
                    (
                        "画面过暗，请打开灯后重拍。"
                        if mean < 35
                        else "画面过曝，请避开强光后重拍。"
                    ),
                    checks,
                )
            if glare:
                return None, "可能逆光，主体偏暗。请换到窗户侧面，补光后重拍。", checks
            if not checks["clarity"]:
                return (
                    None,
                    "画面模糊或对比度低，请稳住手机，点按主体对焦后重拍。",
                    checks,
                )
            buf = BytesIO()
            im.convert("RGB").save(buf, "JPEG")
            return base64.b64encode(buf.getvalue()).decode(), None, checks
    except (ValueError, OSError, Image.DecompressionBombError, SyntaxError):
        return None, "图片无法读取，请重新拍摄", checks


def prepare(encoded):
    image, error, _ = inspect_image(encoded)
    return image, error
