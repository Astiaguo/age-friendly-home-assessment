import base64
from io import BytesIO

from PIL import Image, ImageFilter, ImageStat


def prepare(encoded):
    try:
        with Image.open(BytesIO(base64.b64decode(encoded, validate=True))) as im:
            if im.width * im.height > 16000000 or min(im.size) < 32:
                return None, "请重拍并调整图片尺寸"
            im.thumbnail((1280, 1280))
            gray = im.convert("L")
            stats = ImageStat.Stat(gray)
            if stats.mean[0] < 35 or stats.mean[0] > 225:
                return None, "过暗或过曝，请调整光线后重拍"
            edges = gray.filter(ImageFilter.FIND_EDGES).crop(
                (1, 1, gray.width - 1, gray.height - 1)
            )
            if stats.stddev[0] < 15 or ImageStat.Stat(edges).stddev[0] < 8:
                return None, "对比度低或模糊，请对焦后重拍"
            buf = BytesIO()
            im.convert("RGB").save(buf, "JPEG")
            return base64.b64encode(buf.getvalue()).decode(), None
    except (ValueError, OSError, Image.DecompressionBombError, SyntaxError):
        return None, "图片无法读取，请重新拍摄"
