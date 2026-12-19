/** Nova's buddy: a round mint sprout. Same colours in light and dark, so it reads as a character, not a theme accent. */
export type Mood = "happy" | "wave" | "think" | "serious" | "worried" | "sleep";

export function Buddy({ mood = "happy", size = 220 }: { mood?: Mood; size?: number }) {
  const eyeRy = mood === "serious" ? 8 : mood === "sleep" ? 1.5 : 15;
  const mouth = { happy: "M98 142 Q110 154 122 142", wave: "M98 142 Q110 154 122 142", think: "M104 144 Q110 152 116 144 Q110 137 104 144",
    serious: "M100 145 L120 145", worried: "M98 148 Q110 138 122 148", sleep: "M102 145 Q110 149 118 145" }[mood];
  const armR = mood === "wave" ? "M182 128 Q206 104 198 78" : mood === "think" ? "M182 140 Q170 150 148 150" : "M182 140 Q200 156 192 176";
  const label = { happy: "Nova smiling", wave: "Nova waving", think: "Nova thinking", serious: "Nova looking serious", worried: "Nova looking worried", sleep: "Nova asleep" }[mood];
  return (
    <svg width={size} height={size * 240 / 220} viewBox="0 0 220 240" role="img" aria-label={label} className={"buddy " + mood}>
      <ellipse cx="110" cy="226" rx="56" ry="8" fill="#000" opacity="0.12" />
      <path d="M110 56 Q107 36 111 22" fill="none" stroke="#2F9E7E" strokeWidth="5" strokeLinecap="round" />
      <path d="M110 30 Q88 12 76 28 Q94 40 110 30z" fill="#4CC38A" />
      <path d="M111 26 Q132 6 146 20 Q128 34 111 26z" fill="#34A06F" />
      <path d="M38 140 Q20 156 28 176" fill="none" stroke="#5FC1A8" strokeWidth="13" strokeLinecap="round" />
      <path className="arm-r" d={armR} fill="none" stroke="#5FC1A8" strokeWidth="13" strokeLinecap="round" />
      <ellipse cx="88" cy="206" rx="17" ry="9" fill="#5FC1A8" />
      <ellipse cx="132" cy="206" rx="17" ry="9" fill="#5FC1A8" />
      <path d="M110 52 C162 52 190 90 190 138 C190 184 158 208 110 208 C62 208 30 184 30 138 C30 90 58 52 110 52z" fill="#7ED9C3" />
      <ellipse cx="110" cy="166" rx="46" ry="30" fill="#A8EAD9" />
      <ellipse cx="86" cy="120" rx="13" ry={eyeRy} fill="#1F2A2E" />
      <ellipse cx="134" cy="120" rx="13" ry={eyeRy} fill="#1F2A2E" />
      {mood !== "sleep" && <><circle cx="90" cy="114" r="4.5" fill="#fff" /><circle cx="138" cy="114" r="4.5" fill="#fff" /></>}
      {mood === "worried" && <path d="M72 98 L98 104 M148 98 L122 104" stroke="#1F2A2E" strokeWidth="4" strokeLinecap="round" />}
      <path d={mouth} fill="none" stroke="#1F2A2E" strokeWidth="4" strokeLinecap="round" />
      <circle cx="64" cy="142" r="9" fill="#FF9EB1" opacity="0.75" />
      <circle cx="156" cy="142" r="9" fill="#FF9EB1" opacity="0.75" />
    </svg>
  );
}
