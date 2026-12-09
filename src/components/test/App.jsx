import { useMemo, useState } from "react";
import structure from "./structure.json";
import ObjectSearch from "./ObjectSearch.jsx";
import { SYMBOL_SETS, findObject, getSymbolSet } from "./objects";
import {
  CONTEXTS,
  DEFAULT_SIDC,
  EMPTY_ENTITY,
  SIDC_LENGTH,
  cleanDigits,
  getSeg,
  isValidSidc,
  setSeg,
} from "./sidc";
import { renderMilSymPreviewToSvg } from "../../lib/scid-delta-symbols-min.js";

const PREVIEW_SIZE = 256;

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

/* ---------- допоміжні функції ---------- */

/** Поля форми, значення яких живуть у SIDC (ключ -> сегмент) */
const SIDC_FIELDS = ["HO", "ST", "HQ", "ADR", "S1", "S2"];

const defaultCode = (f) =>
  f.modifiers.find((m) => /^0+$/.test(m.code))?.code ?? f.modifiers[0].code;

/** Значення полів, яких немає в SIDC (дата, текст, число…) */
const initialExtras = () => {
  const v = {};
  for (const s of structure.sections)
    for (const f of s.fields) if (f.t !== "S") v[f.key] = "";
  return v;
};

/** Початковий SIDC: типові значення полів зі structure.json */
const initialSidc = () => {
  let sidc = DEFAULT_SIDC;
  for (const s of structure.sections)
    for (const f of s.fields)
      if (f.t === "S" && SIDC_FIELDS.includes(f.key)) sidc = setSeg(sidc, f.key, defaultCode(f));
  return sidc;
};

/** "2026-12-09T14:30" -> "091430ZDEC26" */
function formatDtg(local) {
  const m = local?.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return "";
  const [, y, mo, d, h, mi] = m;
  return `${d}${h}${mi}Z${MONTHS[+mo - 1]}${y.slice(2)}`;
}

/** Абревіатури SIDC: VV-C-A-SS-S-H-EE-EEEEEE-M1-M2 (довжина = кількість цифр) */
const SIDC_ABBR = [
  { abbr: "VV", len: 2, hint: "Версія" },
  { abbr: "C", len: 1, hint: "Контекст (реальність, навчання, моделювання)" },
  { abbr: "A", len: 1, hint: "Ідентифікація (дружній, ворожий, нейтральний тощо)" },
  { abbr: "SS", len: 2, hint: "Набір символів (повітря, суша, море…)" },
  { abbr: "S", len: 1, hint: "Статус (присутній, пошкоджений, знищений)" },
  { abbr: "H", len: 1, hint: "Штаб / тактична група / хибний індикатор" },
  { abbr: "EE", len: 2, hint: "Ешелон / мобільність / буксирована антена" },
  { abbr: "EEEEEE", len: 6, hint: "Код об'єкта (головний значок)" },
  { abbr: "M1", len: 2, hint: "Модифікатор 1 (дрібний текст у значку, над значком)" },
  { abbr: "M2", len: 2, hint: "Модифікатор 2 (дрібний текст у значку, під значком)" },
];

/** "10031000001211000000" -> "10 0 3 10 0 0 00 121100 00 00" за групами SIDC_ABBR */
function formatSidc(digits) {
  const out = [];
  let i = 0;
  for (const { len } of SIDC_ABBR) {
    if (i >= digits.length) break;
    out.push(digits.slice(i, i + len));
    i += len;
  }
  return out.join(" ");
}

/** Позначки полів форми: ключ сегмента -> абревіатура */
const FIELD_TAGS = {
  CTX: "C",
  HO: "A",
  SS: "SS",
  ST: "S",
  HQ: "H",
  ADR: "EE",
  ENTITY: "EEEEEE",
  S1: "M1",
  S2: "M2",
};

/** Порядок полів — як у SIDC */
const FORM_ORDER = ["CTX", "HO", "SS", "ST", "HQ", "ADR", "ENTITY", "S1", "S2"];

const allFields = structure.sections.flatMap((s) => s.fields);
const fieldByKey = Object.fromEntries(allFields.map((f) => [f.key, f]));

const inputCls =
  "w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 " +
  "placeholder:text-stone-400 focus:border-moss-600 focus:outline-none focus:ring-2 " +
  "focus:ring-moss-600/25 disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-400";

/* ---------- поле форми ---------- */

function Field({ field, value, onChange }) {
  const tag = FIELD_TAGS[field.key];
  const id = `f-${field.key}`;
  const disabled = field.t === "A" && field.enabled === false;
  const res = field.res ?? {};
  let control;

  if (field.t === "S") {
    control = (
      <select id={id} className={inputCls} value={value} onChange={(e) => onChange(e.target.value)}>
        {field.modifiers.map((m) => (
          <option key={m.code} value={m.code}>
            {m.title} ({m.code})
          </option>
        ))}
        {/* код, введений у SIDC вручну, якого немає в довіднику */}
        {!field.modifiers.some((m) => m.code === value) && (
          <option value={value}>Невідоме значення ({value})</option>
        )}
      </select>
    );
  } else if (field.type === "ENUM") {
    control = (
      <select
        id={id}
        className={inputCls}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">— не вибрано —</option>
        {field.items.map((it) => (
          <option key={it.id} value={it.id}>
            {it.fullDisplayName || it.name}
          </option>
        ))}
      </select>
    );
  } else if (field.type === "DTG") {
    control = (
      <input
        id={id}
        type="datetime-local"
        className={inputCls}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  } else if (["SIGNED_NUMBER", "DECIMAL_NUMBER", "ANGLE"].includes(field.type)) {
    const isAngle = field.type === "ANGLE";
    const step = res.fr === 0 ? 1 : res.fr ? 10 ** -res.fr : "any";
    control = (
      <input
        id={id}
        type="number"
        className={inputCls}
        value={value}
        disabled={disabled}
        min={isAngle ? 0 : res.min}
        max={isAngle ? 360 : res.max}
        step={isAngle ? 1 : step}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  } else {
    control = (
      <input
        id={id}
        type="text"
        className={inputCls}
        value={value}
        disabled={disabled}
        maxLength={res.max}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }

  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium text-stone-700">
          {tag && <span className="font-mono text-stone-500">[{tag}] </span>}
          {field.title}
        </label>
        {field.type === "TEXT" && res.max ? (
          <span className="text-xs tabular-nums text-stone-400">
            {value.length}/{res.max}
          </span>
        ) : null}
      </div>
      {control}
    </div>
  );
}

/* ---------- попередній перегляд ---------- */

/** Поле SIDC: можна вводити/вставляти 20 цифр — форма оновиться, щойно код повний */
function SidcInput({ sidc, onChange }) {
  const [draft, setDraft] = useState(null);
  const digits = draft ?? sidc;
  const text = formatSidc(digits);
  const incomplete = draft !== null && draft.length < SIDC_LENGTH;

  const handle = (e) => {
    const d = cleanDigits(e.target.value);
    if (d.length === SIDC_LENGTH) {
      setDraft(null);
      onChange(d);
    } else {
      setDraft(d);
    }
  };

  return (
    <div>
      {/* абревіатури рівно над групами цифр (моноширинний шрифт, 1ch = 1 цифра) */}
      <div
        className="flex gap-[1ch] px-[calc(0.75rem+1px)] pb-1 font-mono text-sm leading-none text-stone-500"
        aria-hidden="true"
      >
        {SIDC_ABBR.map((p, i) => {
          const pos =
            i < 4 ? "left-0" : i > 6 ? "right-0" : "left-1/2 -translate-x-1/2";
          return (
            <span
              key={p.abbr}
              style={{ width: `${p.len}ch` }}
              className="group relative shrink-0 cursor-help overflow-visible text-center"
            >
              <span className="inline-block whitespace-nowrap border-b border-dotted border-stone-400 group-hover:text-moss-700">
                {p.abbr}
              </span>
              <span
                role="tooltip"
                className={
                  "pointer-events-none absolute bottom-full z-10 mb-1 hidden w-max max-w-[220px] " +
                  "whitespace-normal rounded bg-stone-800 px-2 py-1 text-left font-sans text-xs " +
                  "leading-snug text-white shadow-lg group-hover:block " +
                  pos
                }
              >
                <span className="font-mono font-semibold">{p.abbr}</span> — {p.hint}
              </span>
            </span>
          );
        })}
      </div>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        spellCheck={false}
        aria-label="SIDC"
        aria-invalid={incomplete}
        aria-describedby="sidc-hint"
        value={text}
        onChange={handle}
        onBlur={() => setDraft(null)}
        className={
          "w-full rounded-md border bg-white px-3 py-2 font-mono text-sm text-stone-900 " +
          "focus:outline-none focus:ring-2 " +
          (incomplete
            ? "border-amber-500 focus:border-amber-500 focus:ring-amber-500/25"
            : "border-stone-300 focus:border-moss-600 focus:ring-moss-600/25")
        }
      />
      <p id="sidc-hint" className={"mt-1 text-xs " + (incomplete ? "text-amber-700" : "text-stone-500")}>
        {incomplete
          ? `Введено ${digits.length} із ${SIDC_LENGTH} цифр — форма оновиться, коли код буде повним`
          : "Можна ввести або вставити 20 цифр — поля нижче оновляться"}
      </p>
    </div>
  );
}

function Preview({ svg, sidc, filled, onSidcChange, onReset }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(sidc);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* буфер обміну недоступний */
    }
  };

  return (
    <aside className="lg:sticky lg:top-6 lg:self-start">
      <div className="rounded-xl border border-stone-300 bg-white p-5">
        <div className="flex aspect-square items-center justify-center overflow-hidden rounded-lg border border-dashed border-stone-300 bg-moss-50">
          {svg ? (
            <div
              className="h-full w-full [&>svg]:h-full [&>svg]:w-full"
              dangerouslySetInnerHTML={{ __html: svg }}
            />
          ) : (
            <div className="px-6 text-center text-sm text-stone-500">
              <p className="font-medium text-stone-700">Тут буде SVG</p>
              <p className="mt-1 font-mono text-xs">renderMilSymPreviewToSvg()</p>
            </div>
          )}
        </div>

        <div className="mt-5 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-stone-800">SIDC</h2>
          <button
            type="button"
            onClick={copy}
            className="rounded-md px-2 py-1 text-xs font-medium text-moss-700 hover:bg-moss-100 focus-visible:outline-2 focus-visible:outline-moss-600"
          >
            {copied ? "Скопійовано" : "Копіювати"}
          </button>
        </div>
        <div className="mt-2">
          <SidcInput sidc={sidc} onChange={onSidcChange} />
        </div>
        {filled.length > 0 && (
          <dl className="mt-5 space-y-1.5 border-t border-stone-200 pt-4 text-sm">
            {filled.map(([label, val]) => (
              <div key={label} className="flex justify-between gap-3">
                <dt className="text-stone-500">{label}</dt>
                <dd className="text-right font-medium text-stone-800 break-words">{val}</dd>
              </div>
            ))}
          </dl>
        )}

        <button
          type="button"
          onClick={onReset}
          className="mt-5 w-full rounded-md border border-stone-300 px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-moss-600"
        >
          Скинути
        </button>
      </div>
    </aside>
  );
}

/* ---------- застосунок ---------- */

/* Поля секції «Основне»: контекст і набір символів — звичайні списки */
const CONTEXT_FIELD = {
  key: "CTX",
  t: "S",
  title: "Контекст",
  modifiers: CONTEXTS,
};
const SYMBOL_SET_FIELD = {
  key: "SS",
  t: "S",
  title: "Набір символів",
  modifiers: SYMBOL_SETS.map((s) => ({ code: s.code, title: s.nameUa })),
};

export default function App() {
  const [sidc, setSidc] = useState(initialSidc);
  const [extras, setExtras] = useState(initialExtras);
  const setExtra = (key) => (val) => setExtras((v) => ({ ...v, [key]: val }));

  /** Змінює один сегмент SIDC */
  const setPart = (key) => (val) => setSidc((s) => setSeg(s, key, val));

  const symbolSet = getSeg(sidc, "SS");
  const object = useMemo(() => findObject(sidc), [sidc]);
  const entity = getSeg(sidc, "ENTITY");

  /* зміна набору: значок лишається, лише якщо такий самий існує в новому наборі */
  const changeSymbolSet = (code) =>
    setSidc((s) => {
      const next = setSeg(s, "SS", code);
      return findObject(next) ? next : setSeg(next, "ENTITY", EMPTY_ENTITY);
    });

  /* вибір значка підтягує і його набір символів */
  const pickObject = (o) => setSidc((s) => setSeg(setSeg(s, "SS", o.ss), "ENTITY", o.entity));

  /* значення модифікаторів (не SIDC) для рендера */
  const modifiers = useMemo(() => {
    const out = {};
    for (const f of allFields) {
      if (f.t === "S" || !extras[f.key]) continue;
      out[f.key] = f.type === "DTG" ? formatDtg(extras[f.key]) : extras[f.key];
    }
    return out;
  }, [extras]);

  const svg = useMemo(() => {
    const options = {
      width: PREVIEW_SIZE,
      height: PREVIEW_SIZE,
      padding: 0,
      sidc,
      coordinates: [[10, 10]],
    };
    const padding = 10;
    const iconContent = renderMilSymPreviewToSvg(options, padding);
    return iconContent;
  }, [sidc]);

  /* підписи для списку «заповнені поля» */
  const filled = useMemo(() => {
    const rows = Object.entries(modifiers).map(([key, val]) => {
      const f = allFields.find((x) => x.key === key);
      const item = f.items?.find((i) => i.id === val);
      return [f.title, item ? item.acronym || item.name : val];
    });
    const head = [
      ["Контекст", CONTEXTS.find((c) => c.code === getSeg(sidc, "CTX"))?.title ?? "—"],
      ["Набір символів", getSymbolSet(symbolSet)?.nameUa ?? `Невідомий (${symbolSet})`],
    ];
    if (object) head.push(["Значок", object.nameUa]);
    else if (entity !== EMPTY_ENTITY) head.push(["Значок", `Невідомий код (${entity})`]);
    return [...head, ...rows];
  }, [modifiers, object, sidc, symbolSet, entity]);

  return (
    <div className="min-h-screen bg-stone-100 font-sans text-stone-900">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-semibold tracking-tight">Конструктор тактичного знака</h1>

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <form
            onSubmit={(e) => e.preventDefault()}
            className="space-y-4 rounded-xl border border-stone-300 bg-white p-5"
          >
            {FORM_ORDER.map((key) => {
              if (key === "CTX")
                return <Field key={key} field={CONTEXT_FIELD} value={getSeg(sidc, "CTX")} onChange={setPart("CTX")} />;
              if (key === "SS")
                return <Field key={key} field={SYMBOL_SET_FIELD} value={symbolSet} onChange={changeSymbolSet} />;
              if (key === "ENTITY")
                return (
                  <div key={key}>
                    <p className="mb-1 text-sm font-medium text-stone-700">
                      <span className="font-mono text-stone-500">[{FIELD_TAGS.ENTITY}] </span>
                      Головний значок
                    </p>
                    <ObjectSearch
                      value={object}
                      symbolSet={symbolSet}
                      onChange={pickObject}
                      onReset={
                        entity !== EMPTY_ENTITY ? () => setSidc((s) => setSeg(s, "ENTITY", EMPTY_ENTITY)) : undefined
                      }
                    />
                    {!object && entity !== EMPTY_ENTITY && (
                      <p className="mt-2 text-xs text-amber-700">
                        Код значка {entity} відсутній у довіднику вибраного набору символів.
                      </p>
                    )}
                    {symbolSet === "00" && (
                      <p className="mt-2 text-xs text-stone-500">
                        Набір символів не вибрано — пошук іде по всіх наборах, а вибраний значок сам
                        встановить потрібний набір.
                      </p>
                    )}
                  </div>
                );
              const field = fieldByKey[key];
              return field ? (
                <Field key={key} field={field} value={getSeg(sidc, key)} onChange={setPart(key)} />
              ) : null;
            })}
            {/* поля поза SIDC (якщо з'являться у structure.json) */}
            {allFields
              .filter((f) => f.t !== "S")
              .map((f) => (
                <Field key={f.key} field={f} value={extras[f.key] ?? ""} onChange={setExtra(f.key)} />
              ))}
          </form>

          <Preview
            svg={svg}
            sidc={sidc}
            filled={filled}
            onSidcChange={(v) => isValidSidc(v) && setSidc(v)}
            onReset={() => {
              setSidc(initialSidc());
              setExtras(initialExtras());
            }}
          />
        </div>
      </div>
    </div>
  );
}