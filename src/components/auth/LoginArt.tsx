/** `watch`: the eyes follow the typed email. `hide`: wings over the eyes. `peek`: one wing down, the password is shown. */
export type OwlMood = "idle" | "watch" | "hide" | "peek";

const INK = "#0f172a", AMBER = "#f59e0b", PAPER = "#fffbf2";

function School({ x, y, size, wall, roof, glass }: { x: number; y: number; size: number; wall: string; roof: string; glass: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <path d="M0 -204V-232" stroke={wall} strokeWidth="3" strokeLinecap="round" />
      <path className="login-flag" d="M2 -231 L30 -223 L2 -214Z" fill={AMBER} />
      <path d="M-150 -96H150V0H-150Z" fill={wall} />
      <path d="M-162 -94L-140 -120H140L162 -94Z" fill={roof} />
      <path d="M-52 -166H52V0H-52Z" fill={PAPER} />
      <path d="M-66 -162L0 -206L66 -162Z" fill={roof} />
      <circle cy="-134" r="15" fill="#fff" stroke={roof} strokeWidth="4" />
      <path d="M0 -142V-134L6 -130" stroke={INK} strokeWidth="2.6" fill="none" strokeLinecap="round" />
      {[-132, -92, 66, 106].map((w) => <rect key={w} x={w} y="-76" width="26" height="34" rx="4" fill={glass} />)}
      <path d="M-20 0V-46A20 20 0 0 1 20 -46V0Z" fill={roof} />
    </g>
  );
}

/** The same owl as on the sign-in page of the app. */
function Owl({ body, dark, pale, mood, typed }: { body: string; dark: string; pale: string; mood: OwlMood; typed: number }) {
  const left = mood === "hide" || mood === "peek", right = mood === "hide";
  const look = mood === "watch" ? `${-6 + Math.min(typed, 28) * 0.43}px, 5px` : mood === "peek" ? "0px, 5px" : "0px, 0px";
  const wing = (up: boolean, side: 1 | -1) => ({ transform: up ? `translate(${side * 25}px, -42px) rotate(${side * 14}deg)` : "none" });
  const feathers = (
    <>
      <path d="M25 2 C44 6 50 30 45 50 C41 66 32 74 25 74 C18 74 9 66 5 50 C0 30 6 6 25 2Z" fill={dark} />
      <path d="M15 40 q5 6 10 0 q5 6 10 0 M17 54 q4 5 8 0 q4 5 8 0" stroke={pale} strokeWidth="2.4" fill="none" strokeLinecap="round" />
    </>
  );
  return (
    <g className="login-breath">
      <path d="M30 72 C24 52 26 40 30 34 C42 38 52 42 58 48Z M130 72 C136 52 134 40 130 34 C118 38 108 42 102 48Z" fill={dark} />
      <path d="M80 38 C124 38 138 72 138 108 C138 148 112 176 80 176 C48 176 22 148 22 108 C22 72 36 38 80 38Z" fill={body} />
      <circle cx="80" cy="138" r="38" fill={PAPER} />
      <path d="M58 126 q6 7 12 0 M74 126 q6 7 12 0 M90 126 q6 7 12 0 M66 142 q6 7 12 0 M82 142 q6 7 12 0" stroke={pale} strokeWidth="2.6" fill="none" strokeLinecap="round" />
      {[56, 104].map((x) => (
        <g key={x}>
          <circle cx={x} cy="76" r="27" fill={pale} />
          <circle cx={x} cy="75" r="20" fill="#fff" />
          <g className="login-eye" style={{ transform: `translate(${look})` }}>
            <g className="login-blink"><circle cx={x} cy="75" r="9.5" fill={INK} /><circle cx={x + 3.4} cy="71.4" r="3" fill="#fff" /></g>
          </g>
        </g>
      ))}
      <path d="M71 88 Q80 82 89 88 L80 104Z" fill={AMBER} />
      <path d="M50 30 V46 C62 54 98 54 110 46 V30Z" fill="#334155" />
      <path d="M80 6 L142 27 L80 48 L18 27Z" fill={INK} />
      <path d="M80 27 L128 33 V50" stroke={AMBER} strokeWidth="3" fill="none" strokeLinecap="round" /><circle cx="128" cy="53" r="4.5" fill={AMBER} />
      <g transform="translate(6 82)"><g className="login-wing" style={wing(left, 1)}>{feathers}</g></g>
      <g transform="translate(104 82)"><g className="login-wing" style={wing(right, -1)}>{feathers}</g></g>
    </g>
  );
}

/** The picture beside the form: one school by day, or for the Super Admin many schools at night. A new `shake` number makes the owl shake its head. */
export default function LoginArt({ night, mood, typed, shake }: { night?: boolean; mood: OwlMood; typed: number; shake: number }) {
  const sky = night ? ["#3730a3", "#2a2670"] : ["#c7d2fe", "#e0e7ff"];
  return (
    <svg aria-hidden="true" viewBox="0 0 440 520" preserveAspectRatio="xMidYMax slice" className="login-art absolute inset-0 h-full w-full lg:inset-y-10 lg:h-[calc(100%-5rem)]">
      <defs>
        <linearGradient id="login-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={sky[0]} /><stop offset="1" stopColor={sky[1]} /></linearGradient>
        <clipPath id="login-drop"><path d="M212 34 C312 22 396 92 402 202 C408 304 416 366 352 424 C300 470 156 474 96 430 C30 382 26 298 40 204 C54 112 112 46 212 34Z" /></clipPath>
      </defs>
      <g clipPath="url(#login-drop)">
        <rect width="440" height="520" fill="url(#login-sky)" />
        {night ? (
          <>
            <circle cx="318" cy="112" r="30" fill="#fef3c7" /><circle cx="306" cy="104" r="26" fill={sky[0]} />
            {[[96, 150], [142, 96], [196, 128], [236, 74], [262, 168], [352, 188], [70, 226], [166, 196]].map(([x, y], i) => (
              <circle key={x} className="login-star" cx={x} cy={y} r={i % 3 ? 2 : 3} fill="#fff" style={{ animationDelay: `${i * -0.6}s` }} />
            ))}
            <path d="M0 330 C90 286 170 322 240 300 C320 276 380 300 440 286 V520 H0Z" fill="#4338ca" />
            <School x={106} y={326} size={0.3} wall="#e0e7ff" roof="#818cf8" glass="#fcd34d" />
            <School x={330} y={310} size={0.36} wall="#e0e7ff" roof="#a5b4fc" glass="#fcd34d" />
            <path className="login-link" d="M106 252 C150 176 280 176 330 220 M106 252 C130 214 180 214 220 252 M330 220 C296 206 256 220 220 252" fill="none" stroke="#fcd34d" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="2 9" />
            <path d="M0 386 C110 344 200 372 270 360 C340 348 400 360 440 352 V520 H0Z" fill="#312e81" />
            <School x={220} y={378} size={0.52} wall="#fff" roof="#6366f1" glass="#fcd34d" />
          </>
        ) : (
          <>
            <circle className="login-sun" cx="326" cy="126" r="30" fill="#fcd34d" />
            <g className="login-cloud" fill="#fff">
              <path d="M74 178 a17 17 0 0 1 17 -17 a24 24 0 0 1 45 -5 a18 18 0 0 1 22 22Z" />
              <path d="M286 196 a12 12 0 0 1 12 -12 a18 18 0 0 1 34 -4 a14 14 0 0 1 16 16Z" />
            </g>
            <path d="M0 320 C80 270 150 312 230 290 C320 264 380 300 440 270 V520 H0Z" fill="#a5b4fc" />
            <School x={220} y={378} size={0.95} wall="#fff" roof="#4f46e5" glass="#c7d2fe" />
            {[[52, 356, 30], [82, 372, 22], [392, 358, 30], [362, 374, 21]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill="#818cf8" />)}
            <path d="M0 384 C120 360 320 360 440 384 V520 H0Z" fill="#6366f1" />
          </>
        )}
      </g>
      <g transform="translate(140 300)"><g key={shake} className={shake ? "code-wrong" : undefined}>
        <Owl body={night ? "#818cf8" : "#312e81"} dark={night ? "#4f46e5" : "#1e1b4b"} pale="#c7d2fe" mood={mood} typed={typed} />
      </g></g>
    </svg>
  );
}
