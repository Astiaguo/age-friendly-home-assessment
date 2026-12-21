import { useEffect, useRef, useState } from "react";
import { post } from "./api";
import {
  decide,
  describe,
  reading,
  type Feature,
  type Candidate,
} from "./fusion";
import type { Space } from "./household";

type Extraction = {
  candidates: { feature: Feature; value: boolean; phrase: string }[];
  skipped: number;
};
export function FamilyNotes({
  space,
  update,
  proposals,
  setProposals,
  dirty,
  setDirty,
}: {
  space: Space;
  update: (s: Space) => void;
  proposals: Candidate[];
  setProposals: (c: Candidate[]) => void;
  dirty: string;
  setDirty: (s: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (proposals.length) panel.current?.scrollIntoView({ block: "start" });
  }, [proposals]);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  async function extract() {
    const c = new AbortController();
    request.current = c;
    setBusy(true);
    setMsg("");
    const timer = setTimeout(() => c.abort(), 10000);
    try {
      const data = await post<Extraction>(
        "v2/family-note",
        { room: space.room, text: dirty },
        c.signal,
      );
      if (c.signal.aborted) return;
      setProposals(data.candidates.map((x) => ({ ...x, origin: "家属文字" })));
      setMsg(
        data.skipped
          ? "部分描述未匹配，不会记录。请核对已识别内容，其他信息可分句补充。"
          : data.candidates.length
            ? "请逐项核对，确认后才用于报告。"
            : "没有识别出明确事实，请改写或直接点选。",
      );
      if (data.candidates.length) setDirty("");
    } catch {
      setMsg("文字提取未完成，请重试或直接点选。");
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
  }
  function resolve(k: Feature, chosen?: Candidate | "skip") {
    if (chosen === "skip") update(decide(space, k, "unclear", "暂不判断"));
    else if (chosen) {
      const earlier =
        space.origins?.[k] ?? (space.source === "sample" ? "示例" : "此前记录");
      const origin =
        reading(space, k) === chosen.value && !earlier.includes(chosen.origin)
          ? earlier + " · " + chosen.origin
          : chosen.origin;
      update(decide(space, k, chosen.value, origin));
    }
    setProposals(proposals.filter((c) => c.feature !== k));
    setMsg("");
  }
  const keys = [...new Set(proposals.map((p) => p.feature))];
  return (
    <div className="panel note-input" ref={panel}>
      <h2>
        家属补充 <small>选填</small>
      </h2>
      {!proposals.length && (
        <>
          <textarea
            aria-label="家属补充"
            value={dirty}
            rows={3}
            maxLength={500}
            disabled={busy}
            onChange={(e) => {
              setDirty(e.target.value);
              setMsg("");
            }}
            placeholder={
              space.room === "bathroom"
                ? "例如，马桶旁有扶手，地面是防滑砖，洗完澡偶尔有积水。"
                : "例如，门口没有门槛，晚上很暗，地上有杂物。"
            }
          />
          <small>
            只写当前房间，每件事用逗号隔开。文字只在 Mac 解析，不交给视觉模型。
          </small>
          {dirty.trim() && (
            <div className="pair">
              <button
                className="secondary"
                disabled={busy}
                onClick={() => {
                  setDirty("");
                  setMsg("");
                }}
              >
                清空文字
              </button>
              <button className="primary" disabled={busy} onClick={extract}>
                {busy ? "提取中…" : "提取信息"}
              </button>
            </div>
          )}
        </>
      )}
      {msg && <p role="status">{msg}</p>}
      {keys.map((k) => {
        const group = proposals.filter((c) => c.feature === k);
        const old = reading(space, k);
        const has = typeof old === "boolean";
        const conflict =
          new Set([...group.map((c) => c.value), ...(has ? [old] : [])]).size >
          1;
        return (
          <div className="resolution" key={k}>
            <b>
              {conflict
                ? "两种说法不同，选哪一个？"
                : has
                  ? "两条信息一致"
                  : "补充一条信息"}
            </b>
            {has && (
              <p>
                {space.origins?.[k] ?? "此前记录"} · {describe(k, old)}
              </p>
            )}
            {group.map((c, i) => (
              <div key={i}>
                <p>
                  {c.origin}
                  {c.phrase ? " · “" + c.phrase + "”" : ""}
                </p>
                <button className="choice" onClick={() => resolve(k, c)}>
                  {has && !conflict ? "确认一致" : "采用"} ·{" "}
                  {describe(k, c.value)}
                </button>
              </div>
            ))}
            <button className="blue" onClick={() => resolve(k)}>
              {has ? "保留此前记录" : "忽略这项"}
            </button>
            {conflict && (
              <button className="blue" onClick={() => resolve(k, "skip")}>
                暂不判断
              </button>
            )}
          </div>
        );
      })}
      {keys.length > 0 && <small>处理完这些选项后即可生成报告。</small>}
    </div>
  );
}

export function EvidenceList({
  space,
  update,
}: {
  space: Space;
  update?: (s: Space) => void;
}) {
  const keys = Object.keys(space.origins ?? {}) as Feature[];
  const items = keys.filter(
    (k) =>
      typeof reading(space, k) === "boolean" &&
      (!update || !(k in space.answers)),
  );
  if (!items.length) return null;
  return (
    <details className="panel fact-list" open={update ? true : undefined}>
      <summary>{update ? "已采纳的补充" : "查看本次观察来源"}</summary>
      {items.map((k) => (
        <div key={k}>
          <span>
            {describe(k, reading(space, k) === true)}
            <small>{space.origins?.[k]}</small>
          </span>
          {update && (
            <button
              className="blue"
              onClick={() => update(decide(space, k, "unclear", "已移除"))}
            >
              移除
            </button>
          )}
        </div>
      ))}
    </details>
  );
}
