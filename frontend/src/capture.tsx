import { tr } from "./locale";
import { Framing, Feedback, type Quality } from "./framing";
import { useEffect, useRef, useState } from "react";
import {
  initial,
  post,
  questions,
  rooms,
  type Answers,
  type Hazard,
  type Room,
} from "./api";
import type { Mark } from "./PhotoNotes";
type Check = {
  points?: Mark[];
  labels?: Record<string, string>;
  status: "ready" | "retake" | "fallback" | "review";
  message?: string;
  provider?: string;
  checks?: Quality;
  cues?: Record<string, string>;
  answers?: Answers;
  visual?: string[];
};

async function resize(file: File) {
  if (file.size > 25000000)
    throw Error(tr("图片超过 25 MB，请选择较小的照片。"));
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.88);
}
export function Capture({
  room,
  photo,
  save,
  review,
  sample,
  mode,
  manual,
  target,
}: {
  room: Room;
  photo: string;
  save: (p: string) => void;
  review: (
    answers: Answers,
    ai: boolean,
    cues?: Record<string, string>,
    visual?: string[],
    labels?: Check["labels"],
    points?: Mark[],
  ) => void;
  mode?: "live" | "demo";
  manual: () => void;
  target?: Hazard;
  sample: (a: Answers) => void;
}) {
  const [labels, setLabels] = useState<Check["labels"]>();
  const [checks, quality] = useState<Quality>({});
  const [msg, setMsg] = useState("");
  const [host, setHost] = useState("");
  const [busy, setBusy] = useState("");
  const [ready, setReady] = useState(false);
  const [fallback, setFallback] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => {
    return () => {
      pending.current?.abort();
      pending.current = null;
    };
  }, []);
  async function check(data: string | File, provider?: string) {
    const ctrl = new AbortController();
    pending.current?.abort();
    pending.current = ctrl;
    if (!provider) quality({});
    setMsg("");
    setBusy(
      provider ? tr("AI 正在识别可见隐患…") : tr("正在检查亮度与清晰度…"),
    );
    setReady(false);
    setFallback(false);
    const timer = setTimeout(() => ctrl.abort(), provider ? 170000 : 15000);
    try {
      const url = typeof data === "string" ? data : await resize(data);
      if (pending.current !== ctrl) return;
      save(url);
      const res = await post<Check>(
        "v1/photo",
        {
          room,
          image: url.split(",")[1],
          consent_host: provider,
          focus: target,
        },
        ctrl.signal,
      );
      if (pending.current !== ctrl) return;
      if (res.labels) setLabels(res.labels);
      if (res.checks) quality(res.checks);
      if (res.status === "retake") {
        setMsg(tr(res.message!));
        return;
      }
      if (res.status === "review" && res.answers) {
        review(
          res.answers,
          true,
          res.cues,
          res.visual,
          res.labels ?? labels,
          res.points,
        );
        return;
      }
      setReady(true);
      setHost(res.provider || "");
      if (res.status === "fallback") {
        setMsg(
          tr(res.message || "") || tr("AI 暂时无法识别，请对照照片自行确认。"),
        );
        setFallback(true);
      }
    } catch (e) {
      if (pending.current !== ctrl) return;
      if (provider) {
        setReady(true);
        setFallback(true);
        setMsg(tr("识别失败，可以改为手动核对。"));
      } else {
        save("");
        setMsg(
          e instanceof Error && e.message.includes("25 MB")
            ? e.message
            : tr("无法读取或检查照片，请检查服务并重新选择 JPG 或 PNG。"),
        );
      }
    } finally {
      clearTimeout(timer);
      if (pending.current === ctrl) setBusy("");
    }
  }
  return (
    <>
      <Framing
        room={room}
        busy={!!busy}
        demo={mode === "demo"}
        photo={photo}
        target={target}
        onPhoto={(f) => void check(f)}
      />
      <Feedback checks={checks} />
      {busy && (
        <p role="status" className="working">
          {busy}
        </p>
      )}
      {msg && <p role="alert">{msg}</p>}
      {ready && (
        <div className="panel pad">
          <b>{tr("照片已通过质检")}</b>
          <p className="note">
            {tr("仅检查画质。照片无法精确测量高差或判断湿地摩擦力。")}{" "}
          </p>
          <p>
            {host === "ollama-local"
              ? tr(
                  "将在这台 Mac 上使用 Qwen3-VL 2B 分析照片，不发送给云端。首次运行可能需要一分钟。",
                )
              : host
                ? tr(
                    "照片已在 Mac 上完成质检。选择 AI 识别将把处理后的照片发送至 ",
                  ) +
                  host +
                  tr("。")
                : tr("照片仅在本机检查清晰度和亮度。") +
                  (fallback ? "" : tr("未启用在线 AI，请自行核对隐患。"))}
          </p>
          {host && (
            <button className="primary" onClick={() => check(photo, host)}>
              {host === "ollama-local"
                ? tr("使用本地 AI 识别")
                : tr("同意发送并使用 AI 识别")}
            </button>
          )}
          <button
            className={host ? "link" : "primary"}
            onClick={() =>
              review(initial(room), false, undefined, undefined, labels)
            }
          >
            {tr("对照照片手动核对")}{" "}
          </button>
        </div>
      )}
      {!busy && (
        <>
          {mode !== "demo" && (
            <div className="pair">
              {[tr("拍照"), tr("从相册选择")].map((title, i) => (
                <label
                  className={!i && !ready ? "primary" : "secondary"}
                  key={title}
                >
                  {!i && photo ? tr("重新拍照") : title}
                  <input
                    type="file"
                    aria-label={title}
                    accept="image/*"
                    capture={i ? undefined : "environment"}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) void check(f);
                    }}
                  />
                </label>
              ))}
            </div>
          )}
          {mode !== "demo" && !ready && !target && (
            <button className="link" onClick={manual}>
              {tr("不拍照，直接填写")}{" "}
            </button>
          )}
          {mode !== "live" && !target && (
            <button
              className="link"
              onClick={async () => {
                const controller = new AbortController();
                pending.current = controller;
                const timer = setTimeout(() => controller.abort(), 10000);
                setBusy(tr("正在加载模拟观察…"));
                try {
                  const res = await fetch("/api/v1/sample/" + room, {
                    signal: controller.signal,
                  });
                  if (!res.ok) throw Error();
                  const data = await res.json();
                  if (!controller.signal.aborted) sample(data);
                } catch {
                  setMsg(tr("示例加载失败，请重试。"));
                } finally {
                  clearTimeout(timer);
                  setBusy("");
                }
              }}
            >
              {tr("不用照片，体验")}
              {rooms[room][0]}
              {tr("示例")}{" "}
            </button>
          )}
        </>
      )}
    </>
  );
}
const cueRule: Partial<Record<Hazard, string>> = {
  no_toilet_grab_bar: "W02",
  no_shower_grab_bar: "W04",
  no_shower_anti_slip_mat: "W03",
};
export function Review({
  simulated,
  cues,
  origins,
  photo,
  answers,
  set,
  ai,
}: {
  photo: string;
  answers: Answers;
  simulated: boolean;
  cues?: Record<string, string>;
  origins?: Partial<Record<Hazard, string>>;
  set: (a: Answers, k: Hazard) => void;
  ai: boolean;
}) {
  return (
    <>
      {photo ? null : simulated ? (
        <div className="panel pad">
          <b>
            {tr("模拟识别到")}{" "}
            {Object.values(answers).filter((v) => v === true).length}{" "}
            {tr("项潜在隐患")}{" "}
          </b>
          <p>{tr("以下为预设示例，可修改任一观察，查看改造方案如何变化。")}</p>
        </div>
      ) : (
        <p className="note">
          {tr("仅记录房间本身的情况，供本次所有长者共用。")}
        </p>
      )}
      <p className="note">
        {ai ? tr("请按实际情况确认。") : tr("请逐项核对所选空间。")}
        {tr("不清楚的可以跳过。")}{" "}
      </p>
      {(Object.keys(answers) as Hazard[]).map((k) => (
        <div className="panel pad question" key={k}>
          <b>{questions[k]}</b>
          {answers[k] === "unclear" && cues?.[cueRule[k] ?? ""] && (
            <small className="origin">
              {tr("照片线索 ·")} {tr(cues[cueRule[k] ?? ""])}
            </small>
          )}
          {origins?.[k] && <small className="origin">{origins[k]}</small>}
          <div className="pair">
            {([true, false, "unclear"] as const).map((v, i) => (
              <button
                key={i}
                aria-pressed={answers[k] === v}
                className={answers[k] === v ? "chosen" : ""}
                onClick={() => set({ ...answers, [k]: v }, k)}
              >
                {[tr("是"), tr("否"), tr("不确定")][i]}
              </button>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}
