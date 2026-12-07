import { useMemo, useState } from "react";
import {
  applyPlan,
  buildPlan,
  recsFor,
  recToPlace,
  STYLES,
  type Pace,
  type PlanOptions,
} from "../recs/plan";
import type { TripStore } from "../store";
import { KINDS, kindInfo, type Kind, type Trip } from "../types";
import { addDays, shortDate, toDateStr } from "../util";
import SaveBadge from "./SaveBadge";
import Popular, { ExtStats, Hours, REGIONS } from "./Popular";
import { buildAutoPlan, gatherAuto, type AutoRec } from "../recs/auto";
import { checkPlace, extReady, STATUS_KO, type ExtPlace } from "../ext";

/** 지역을 바꿔 일정을 새로 짜면, 예전 지역 이름이 들어간 제목·문구도 새 지역으로 바꾼다 (직접 쓴 제목은 그대로). */
export function retitle(t: Trip, region: string, nDays: number): Pick<Trip, "title" | "tagline"> {
  const others = [...REGIONS, t.region.trim()].filter((r) => r && r !== region);
  const stale = (s: string) => !s.trim() || t.isSample || others.some((r) => s.includes(r));
  const len = nDays > 1 ? `${nDays - 1}박 ${nDays}일` : "당일치기";
  return {
    title: stale(t.title) ? `${region} ${len}` : t.title,
    tagline: stale(t.tagline) ? `${region} 인기 장소에서 도장 모으는 모험` : t.tagline,
  };
}

const PACES: { id: Pace; ko: string; sub: string }[] = [
  { id: "relaxed", ko: "여유", sub: "하루 4곳" },
  { id: "normal", ko: "보통", sub: "하루 5곳" },
  { id: "packed", ko: "알차게", sub: "밤까지 6곳" },
];

export default function Recs({
  store,
  trip,
  initialDay = 0,
  onBack,
  onApplied,
}: {
  store: TripStore;
  trip: Trip;
  initialDay?: number;
  onBack: () => void;
  onApplied: () => void;
}) {
  const recs = recsFor(trip.region || "후쿠오카");
  const [tab, setTab] = useState<"plan" | "browse" | "popular">(
    trip.days.some((d) => d.places.length) && !trip.isSample
      ? recs
        ? "browse"
        : "popular"
      : "plan",
  );
  const [msg, setMsg] = useState("");
  const flash = (s: string) => {
    setMsg(s);
    window.setTimeout(() => setMsg(""), 2500);
  };

  // ── 일정 만들기 ──
  const [opt, setOpt] = useState<PlanOptions>({
    days: Math.max(1, trip.days.length),
    styles: ["맛집"],
    pace: "normal",
    dayTrips: true,
    arriveAfternoon: true,
    leaveMorning: true,
  });
  const [seed, setSeed] = useState(0);
  const [shown, setShown] = useState(false);
  // 어디 기준으로 만들지: 직접 고른 목록(후쿠오카) 또는 구글·네이버 인기 장소(어느 지역이든)
  const [planRegion, setPlanRegion] = useState(trip.region || "후쿠오카");
  const localRecs = recsFor(planRegion);
  const [sourcePick, setSourcePick] = useState<"local" | "auto">("local");
  const source = localRecs ? sourcePick : "auto";
  const [auto, setAuto] = useState<{ key: string; recs: AutoRec[] } | null>(
    null,
  );
  const [autoBusy, setAutoBusy] = useState(false);
  const [autoErr, setAutoErr] = useState("");
  const autoKey =
    planRegion.trim() +
    "|" +
    opt.styles
      .filter((s) => ["라멘", "카페", "쇼핑", "야경", "온천"].includes(s))
      .join(",");
  const plan = useMemo(() => {
    if (!shown) return null;
    if (source === "local")
      return localRecs ? buildPlan(localRecs, opt, seed) : null;
    return auto ? buildAutoPlan(auto.recs, opt, seed, planRegion.trim()) : null;
  }, [shown, source, localRecs, auto, opt, seed, planRegion]);
  const make = async () => {
    if (source === "auto" && auto?.key !== autoKey) {
      setAutoBusy(true);
      setAutoErr("");
      try {
        const r = await gatherAuto(planRegion.trim(), opt.styles);
        if (!r.length)
          throw new Error(
            "이 지역에서 장소를 찾지 못했어요. 지역 이름을 바꿔 보세요.",
          );
        setAuto({ key: autoKey, recs: r });
        setSeed(0);
        setShown(true);
      } catch (e) {
        setAutoErr(e instanceof Error ? e.message : String(e));
      } finally {
        setAutoBusy(false);
      }
      return;
    }
    if (shown) setSeed((s) => s + 1);
    setShown(true);
  };
  const set = <K extends keyof PlanOptions>(k: K, v: PlanOptions[K]) =>
    setOpt((o) => ({ ...o, [k]: v }));
  const toggleStyle = (s: string) =>
    set(
      "styles",
      opt.styles.includes(s)
        ? opt.styles.filter((x) => x !== s)
        : [...opt.styles, s],
    );

  const start = trip.days[0]?.date || toDateStr(new Date());
  const apply = (mode: "replace" | "append") => {
    if (!plan) return;
    const has = trip.days.some((d) => d.places.length);
    if (
      mode === "replace" &&
      has &&
      !confirm(
        "지금 일정의 장소를 추천 일정으로 바꿀까요? [되돌리기]로 되돌릴 수 있어요.",
      )
    )
      return;
    store.update((t) => {
      let days = applyPlan(t.days, plan, mode, (i) => addDays(start, i));
      if (mode === "replace") days = days.slice(0, Math.max(plan.length, 1));
      const region = planRegion.trim() || t.region;
      return {
        ...t,
        ...(mode === "replace" ? retitle(t, region, days.length) : {}),
        region,
        isSample: false,
        routeIsExample: true,
        days,
      };
    });
    onApplied();
  };

  // ── 둘러보기 ──
  const [area, setArea] = useState("전체");
  const [kind, setKind] = useState<Kind | "전체">("전체");
  const [q, setQ] = useState("");
  const [day, setDay] = useState(
    Math.min(initialDay, Math.max(0, trip.days.length - 1)),
  );
  const areas = useMemo(
    () => (recs ? ["전체", ...new Set(recs.map((r) => r.area))] : []),
    [recs],
  );
  const inTrip = useMemo(
    () =>
      new Set(
        trip.days.flatMap((d) => d.places.map((p) => p.localName || p.name)),
      ),
    [trip],
  );
  const list = (recs ?? []).filter(
    (r) =>
      (area === "전체" || r.area === area) &&
      (kind === "전체" || r.kind === kind) &&
      (!q.trim() ||
        [r.name, r.localName, r.memo, r.area, ...r.tags]
          .join(" ")
          .includes(q.trim())),
  );

  const add = (id: string) => {
    const r = recs!.find((x) => x.id === id)!;
    if (!trip.days.length) return;
    store.update((t) => ({
      ...t,
      days: t.days.map((d, i) =>
        i === day ? { ...d, places: [...d.places, recToPlace(r)] } : d,
      ),
    }));
    flash(
      `${day + 1}일차에 '${r.name}'을(를) 넣었어요. 시간은 편집에서 정해 주세요.`,
    );
  };

  // ── 실시간 확인 (구글 장소) ──
  const [live, setLive] = useState<
    Record<string, ExtPlace | null | "loading" | { error: string }>
  >({});
  const check = async (id: string, q: string) => {
    setLive((m) => ({ ...m, [id]: "loading" }));
    try {
      const p = await checkPlace(q);
      setLive((m) => ({ ...m, [id]: p }));
    } catch (e) {
      setLive((m) => ({
        ...m,
        [id]: { error: e instanceof Error ? e.message : String(e) },
      }));
    }
  };

  const daySelect = trip.days.length > 0 && (
    <label className="field inline">
      <span>넣을 날</span>
      <select value={day} onChange={(e) => setDay(Number(e.target.value))}>
        {trip.days.map((d, i) => (
          <option key={i} value={i}>
            {i + 1}일차 {shortDate(d.date)} {d.title}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <main className="recs screen">
      <header className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="돌아가기">
          ←
        </button>
        <div className="topbar-title">
          <b>🎯 추천</b>
        </div>
        <button
          className="btn btn-sm btn-paper2"
          onClick={store.undo}
          disabled={!store.canUndo}
        >
          ↶ 되돌리기
        </button>
        <SaveBadge store={store} />
      </header>

      <nav className="seg" role="tablist">
        <button
          role="tab"
          aria-selected={tab === "plan"}
          className={tab === "plan" ? "is-on" : ""}
          onClick={() => setTab("plan")}
        >
          일정 만들기
        </button>
        {recs && (
          <>
            <button
              role="tab"
              aria-selected={tab === "browse"}
              className={tab === "browse" ? "is-on" : ""}
              onClick={() => setTab("browse")}
            >
              현지 추천 ({recs.length})
            </button>
          </>
        )}
        <button
          role="tab"
          aria-selected={tab === "popular"}
          className={tab === "popular" ? "is-on" : ""}
          onClick={() => setTab("popular")}
        >
          🔥 인기 장소
        </button>
      </nav>

      {tab === "popular" && (
        <>
          {!recs && (
            <p className="note">
              ‘{trip.region || "이 지역"}’은 직접 고른 추천 목록이 아직 없어요.
              구글·네이버 인기 장소로 찾아보세요.
            </p>
          )}
          <Popular
            store={store}
            trip={trip}
            day={day}
            flash={flash}
            daySelect={daySelect}
          />
        </>
      )}

      {tab === "plan" && (
        <>
          <section className="card panel">
            <h2>어떤 여행인가요?</h2>
            <div className="field">
              <span>어디로</span>
              <input
                className="search"
                value={planRegion}
                onChange={(e) => {
                  setPlanRegion(e.target.value);
                  setShown(false);
                }}
                placeholder="지역 (예: 오사카)"
                aria-label="여행 지역"
              />
              <div className="chips-scroll">
                {REGIONS.map((r) => (
                  <button
                    key={r}
                    className={`chip${planRegion === r ? " is-on k-gold" : ""}`}
                    onClick={() => {
                      setPlanRegion(r);
                      setShown(false);
                    }}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
            {localRecs && (
              <div className="field">
                <span>무엇으로 만들까요</span>
                <div className="kinds" role="radiogroup">
                  <button
                    role="radio"
                    aria-checked={source === "local"}
                    className={`chip${source === "local" ? " is-on k-gold" : ""}`}
                    onClick={() => {
                      setSourcePick("local");
                      setShown(false);
                    }}
                  >
                    현지 추천 <small>직접 고른 {localRecs.length}곳</small>
                  </button>
                  <button
                    role="radio"
                    aria-checked={source === "auto"}
                    className={`chip${source === "auto" ? " is-on k-gold" : ""}`}
                    onClick={() => {
                      setSourcePick("auto");
                      setShown(false);
                    }}
                  >
                    🔥 인기 장소 <small>구글·네이버</small>
                  </button>
                </div>
              </div>
            )}
            {source === "auto" && (
              <p className="hint">
                구글 리뷰·평점과 한국 블로그 언급이 많은 곳으로, 가까운 곳끼리
                하루씩 묶어 짜요.
              </p>
            )}
            <div className="field">
              <span>며칠</span>
              <div className="stepper">
                <button
                  className="btn btn-sm btn-paper2"
                  onClick={() => set("days", Math.max(1, opt.days - 1))}
                  aria-label="하루 빼기"
                >
                  −
                </button>
                <b className="num">{opt.days}일</b>
                <button
                  className="btn btn-sm btn-paper2"
                  onClick={() => set("days", Math.min(10, opt.days + 1))}
                  aria-label="하루 더하기"
                >
                  +
                </button>
              </div>
            </div>
            <div className="field">
              <span>좋아하는 것 (여러 개)</span>
              <div className="kinds">
                {STYLES.map((s) => (
                  <button
                    key={s}
                    className={`chip${opt.styles.includes(s) ? " is-on k-gold" : ""}`}
                    aria-pressed={opt.styles.includes(s)}
                    onClick={() => toggleStyle(s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
            <div className="field">
              <span>속도</span>
              <div className="kinds" role="radiogroup">
                {PACES.map((p) => (
                  <button
                    key={p.id}
                    role="radio"
                    aria-checked={opt.pace === p.id}
                    className={`chip${opt.pace === p.id ? " is-on k-gold" : ""}`}
                    onClick={() => set("pace", p.id)}
                  >
                    {p.ko} <small>{p.sub}</small>
                  </button>
                ))}
              </div>
            </div>
            {source === "local" && (
              <label className="check">
                <input
                  type="checkbox"
                  checked={opt.dayTrips}
                  onChange={(e) => set("dayTrips", e.target.checked)}
                />{" "}
                근교 하루 코스 넣기 (다자이후·야나가와 등)
              </label>
            )}
            <label className="check">
              <input
                type="checkbox"
                checked={opt.arriveAfternoon}
                onChange={(e) => set("arriveAfternoon", e.target.checked)}
              />{" "}
              첫날은 낮에 도착
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={opt.leaveMorning}
                onChange={(e) => set("leaveMorning", e.target.checked)}
              />{" "}
              마지막 날은 오후에 출발
            </label>
            <button
              className="btn btn-coral btn-big wide-in"
              onClick={make}
              disabled={
                autoBusy ||
                !planRegion.trim() ||
                (source === "auto" && !extReady())
              }
            >
              {autoBusy
                ? "인기 장소 모으는 중…"
                : shown && plan
                  ? "🎲 다른 조합으로"
                  : "✨ 추천 일정 만들기"}
            </button>
            {source === "auto" && !extReady() && (
              <p className="hint">
                인기 장소로 만들기는 공유 링크(#k=…)로 연 앱에서만 돼요.
              </p>
            )}
            {autoErr && <p className="hint err">⚠ {autoErr}</p>}
          </section>

          {plan && (
            <>
              {plan.map((d, i) => (
                <section className="card panel day" key={i}>
                  <div className="day-head">
                    <span className="stage-label">
                      STAGE {i + 1}{" "}
                      <small>
                        {shortDate(trip.days[i]?.date || addDays(start, i))}
                      </small>
                    </span>
                    <b>{d.title}</b>
                  </div>
                  <ul className="elist">
                    {d.places.map((p) => (
                      <li key={p.id} className={`erow k-${p.kind}`}>
                        <div className="erow-main static">
                          <span className="erow-time num">{p.time}</span>
                          <span aria-hidden>{kindInfo(p.kind).icon}</span>
                          <span className="erow-name">{p.name}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
              <div className="sticky-actions">
                <button
                  className="btn btn-coral btn-big"
                  onClick={() => apply("replace")}
                >
                  이 일정으로 바꾸기
                </button>
                <button
                  className="btn btn-paper"
                  onClick={() => apply("append")}
                >
                  지금 일정 뒤에 더하기
                </button>
              </div>
              <p className="note">
                {source === "local"
                  ? "직접 고른 목록에서"
                  : "구글 리뷰·평점과 네이버 블로그 언급으로 고른 인기 장소에서"}{" "}
                동선을 고려해 만든 예시예요. 영업시간·휴무는 지도 링크에서 꼭
                확인하세요.
              </p>
            </>
          )}
        </>
      )}

      {recs && (
        <>
          {tab === "browse" && (
            <>
              <section className="filters">
                <input
                  className="search"
                  placeholder="🔎 라멘, 야경, 신사…"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  aria-label="추천 장소 검색"
                />
                <div className="chips-scroll">
                  {areas.map((a) => (
                    <button
                      key={a}
                      className={`chip${area === a ? " is-on k-gold" : ""}`}
                      onClick={() => setArea(a)}
                    >
                      {a}
                    </button>
                  ))}
                </div>
                <div className="chips-scroll">
                  <button
                    className={`chip${kind === "전체" ? " is-on k-gold" : ""}`}
                    onClick={() => setKind("전체")}
                  >
                    전체
                  </button>
                  {KINDS.filter((k) => recs.some((r) => r.kind === k.id)).map(
                    (k) => (
                      <button
                        key={k.id}
                        className={`chip k-${k.id}${kind === k.id ? " is-on" : ""}`}
                        onClick={() => setKind(k.id)}
                      >
                        {k.icon} {k.ko}
                      </button>
                    ),
                  )}
                </div>
                {daySelect}
              </section>

              {list.map((r) => {
                const k = kindInfo(r.kind);
                const already = inTrip.has(r.localName) || inTrip.has(r.name);
                return (
                  <article key={r.id} className={`card rec k-${r.kind}`}>
                    <div className="quest-top">
                      <span className={`chip k-${r.kind}`}>
                        {k.icon} {k.ko}
                      </span>
                      <span className="quest-no">📍 {r.area}</span>
                    </div>
                    <h3>{r.name}</h3>
                    <p className="local">{r.localName}</p>
                    <p className="memo">{r.memo}</p>
                    <div className="tags">
                      {r.tags.map((t) => (
                        <span key={t}>#{t}</span>
                      ))}
                      <span>
                        · 약{" "}
                        {r.stay >= 60
                          ? `${Math.round((r.stay / 60) * 10) / 10}시간`
                          : `${r.stay}분`}
                      </span>
                    </div>
                    <LiveInfo v={live[r.id]} />
                    <div className="links">
                      {extReady() && live[r.id] === undefined && (
                        <button
                          className="btn btn-sm btn-paper2"
                          onClick={() =>
                            check(r.id, `${r.localName} ${r.area}`)
                          }
                        >
                          🔎 실시간 확인
                        </button>
                      )}
                      <a
                        className="btn btn-sm btn-paper2"
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(r.localName)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        🗺 지도
                      </a>
                      <button
                        className="btn btn-sm btn-coral"
                        onClick={() => add(r.id)}
                        disabled={!trip.days.length}
                      >
                        {already
                          ? "✓ 일정에 있음 · 또 넣기"
                          : `+ ${day + 1}일차에 넣기`}
                      </button>
                    </div>
                  </article>
                );
              })}
              {!list.length && (
                <p className="note">조건에 맞는 장소가 없어요.</p>
              )}
            </>
          )}
        </>
      )}

      {msg && (
        <div className="toast" role="status">
          {msg}
        </div>
      )}
    </main>
  );
}

function LiveInfo({
  v,
}: {
  v: ExtPlace | null | "loading" | { error: string } | undefined;
}) {
  const [open, setOpen] = useState(false);
  if (v === undefined) return null;
  if (v === "loading") return <p className="note">구글에서 확인하는 중…</p>;
  if (v === null)
    return (
      <p className="note">구글에서 찾지 못했어요. 지도 링크로 확인해 주세요.</p>
    );
  if ("error" in v) return <p className="note err">⚠ {v.error}</p>;
  const closed = STATUS_KO[v.status];
  return (
    <div className="live">
      {closed && <span className="badge-closed">{closed}</span>}
      <ExtStats p={v} />
      {v.hours.length > 0 && (
        <button
          className="link-btn"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
        >
          🕒 영업시간 {open ? "접기" : "보기"}
        </button>
      )}
      {open && <Hours hours={v.hours} />}
      <small className="attribution">Google Maps 기준 · {v.name}</small>
    </div>
  );
}
