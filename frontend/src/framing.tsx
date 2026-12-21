import { tr } from "./locale";
import { useRef, useState, useEffect } from "react";
import { Guide } from "./guide";
import { rooms, type Hazard, type Room } from "./api";
export const targets: Partial<Record<Hazard, [string, string]>> = {
  door_threshold: [
    tr("入口"),
    tr("从侧面平视入口，让门内外地面和底框同时入镜。"),
  ],
  floor_clutter: [tr("通道"), tr("沿通道方向拍，保留两侧边界和脚下的地面。")],
  no_toilet_grab_bar: [tr("马桶两侧"), tr("拍下如厕起身时手能扶到的地方。")],
  no_shower_grab_bar: [
    tr("洗浴支撑"),
    tr("站在干处，拍下进出和转身时会扶的位置。"),
  ],
  no_shower_anti_slip_mat: [
    tr("洗浴地面"),
    tr("站在干区向下取景，拍全地面、地漏和入口。"),
  ],
};
export type Quality = Partial<
  Record<"size" | "exposure" | "backlight" | "clarity", boolean>
>;
export function Feedback({ checks }: { checks: Quality }) {
  const labels = {
    size: tr("尺寸"),
    exposure: tr("亮度"),
    backlight: tr("逆光检查"),
    clarity: tr("清晰度"),
  };
  return (
    <div className="qc" role="status">
      {(Object.keys(labels) as (keyof Quality)[]).map((k) =>
        checks[k] === undefined ? null : (
          <span key={k} className={checks[k] ? "" : "failed"}>
            {checks[k] ? "✓" : "!"} {labels[k]}
            {checks[k] ? tr("通过") : tr("需调整")}
          </span>
        ),
      )}
    </div>
  );
}
export function Framing({
  room,
  photo,
  busy,
  demo,
  target,
  onPhoto,
}: {
  room: Room;
  photo: string;
  busy: boolean;
  demo: boolean;
  target?: Hazard;
  onPhoto: (f: File) => void;
}) {
  const [goal, choose] = useState<Hazard | undefined>(target);
  const [live, setLive] = useState(false);
  const [warning, warn] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const handle = useRef(0);
  const guide = goal && targets[goal];
  const low = goal === "door_threshold" || goal === "no_shower_anti_slip_mat";
  const canStream =
    window.isSecureContext && !!navigator.mediaDevices?.getUserMedia;
  function stop() {
    handle.current++;
    const v = video.current;
    if (v?.srcObject) {
      (v.srcObject as MediaStream).getTracks().forEach((t) => t.stop());
      v.srcObject = null;
    }
  }
  useEffect(() => {
    const v = video.current;
    return () => {
      handle.current++;
      (v?.srcObject as MediaStream | null)
        ?.getTracks()
        .forEach((t) => t.stop());
    };
  }, []);
  useEffect(() => {
    if (photo || busy) {
      stop();
      setLive(false);
    }
  }, [photo, busy]);
  async function start() {
    const token = ++handle.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } },
      });
      if (!video.current || token !== handle.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      video.current.srcObject = stream;
      setLive(true);
      await video.current.play();
    } catch {
      if (token === handle.current) {
        stop();
        setLive(false);
        warn(tr("无法开启实时取景，请用下方系统相机。"));
      }
    }
  }
  function snap() {
    const v = video.current;
    if (!v?.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    stop();
    setLive(false);
    const token = handle.current;
    c.toBlob(
      (blob) => {
        if (blob && handle.current === token)
          onPhoto(new File([blob], "capture.jpg", { type: "image/jpeg" }));
      },
      "image/jpeg",
      0.93,
    );
  }
  return (
    <>
      {!demo && !target && !photo && (
        <div className="chips angles">
          <button aria-pressed={!goal} onClick={() => choose(undefined)}>
            {tr("全景")}{" "}
          </button>
          {(
            [
              "door_threshold",
              room === "bathroom" ? "no_toilet_grab_bar" : "floor_clutter",
              ...(room === "bathroom" ? ["no_shower_anti_slip_mat"] : []),
            ] as Hazard[]
          ).map((k) => (
            <button key={k} aria-pressed={goal === k} onClick={() => choose(k)}>
              {targets[k]?.[0]}
            </button>
          ))}
        </div>
      )}
      <div className="viewfinder">
        {!live && !photo && <Guide room={room} />}
        {photo && <img src={photo} alt={tr("本次房间照片")} />}
        <video ref={video} muted playsInline hidden={!live} />
        {!demo && !photo && (
          <div
            aria-hidden
            className={
              "frame " +
              (low
                ? "low-angle"
                : goal === "no_toilet_grab_bar"
                  ? "toilet"
                  : "")
            }
          />
        )}
        {!photo && (
          <span className="guideLabel">
            {live ? tr("实时取景") : tr("构图示意")} ·{" "}
            {guide?.[0] ?? tr("全景")}
          </span>
        )}
      </div>
      {!demo && (
        <>
          <p className="note">
            {guide?.[1] ?? rooms[room][2]}{" "}
            {canStream ? "" : tr("按示意构图，系统相机内不显示线框。")}
            {tr("照片会传至 Mac 质检，请避开人像和私人文件。")}{" "}
          </p>
          {warning && <p role="alert">{warning}</p>}
          {!busy &&
            !photo &&
            canStream &&
            (live ? (
              <div className="pair">
                <button
                  className="blue"
                  onClick={() => {
                    stop();
                    setLive(false);
                  }}
                >
                  {tr("关闭取景")}{" "}
                </button>
                <button className="primary" onClick={snap}>
                  {tr("拍下这一张")}{" "}
                </button>
              </div>
            ) : (
              <button className="link" onClick={start}>
                {tr("开启实时引导")}{" "}
              </button>
            ))}
        </>
      )}
    </>
  );
}
