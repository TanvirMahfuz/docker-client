import { useId } from "react";

/**
 * PortOwl's hat, eyes and monocle (public/brand/eyes-*.svg), drawn inline so
 * the parts can move and take the theme's colours. It looks around and blinks;
 * the motion is in app.css and stops with "reduce motion".
 */
export default function Owl({ size = 64, label }) {
  // Several owls can be on screen: their masks need ids of their own.
  const id = `owl${useId().replace(/[^\w-]/g, "")}`;
  const all = <rect x="-50" y="-50" width="300" height="300" fill="#fff" />;
  const area = { maskUnits: "userSpaceOnUse", x: -50, y: -50, width: 300, height: 300 };
  return (
    <svg
      className="owl"
      width={size}
      height={size}
      viewBox="0 0 200 200"
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      <defs>
        {/* The slanted brows cut off the top of each eye */}
        <mask id={`${id}-brows`} {...area}>
          {all}
          <path d="M36 96 L36 122 L101 135 L101 96 Z M99 96 L99 132 L172 116 L172 96 Z" />
        </mask>
        {/* Gaps between the hat's crown, its band and its brim */}
        <mask id={`${id}-brim`} {...area}>
          {all}
          <g transform="rotate(-6 100 80)">
            <path d="M65 66 L135 66 L137 77 L63 77 Z" />
            <path d={BRIM} stroke="#000" strokeWidth="6" strokeLinejoin="round" />
          </g>
        </mask>
      </defs>
      <g mask={`url(#${id}-brows)`}>
        <g className="owl__eye">
          <circle className="owl__iris" cx="68" cy="138" r="25" />
          <circle className="owl__pupil" cx="70" cy="143" r="10" />
        </g>
        <g className="owl__eye">
          <circle className="owl__iris" cx="134" cy="136" r="31" />
          <circle className="owl__pupil" cx="133" cy="142" r="13" />
        </g>
      </g>
      <circle className="owl__monocle" cx="134" cy="136" r="40" strokeWidth="7" />
      <path className="owl__monocle owl__chain" d="M163 165 Q178 178 171 194" strokeWidth="6" />
      <g className="owl__hat">
        <g mask={`url(#${id}-brim)`}>
          <path d="M62 86 L70 34 Q85 23 100 34 Q115 23 130 34 L138 86 Z" transform="rotate(-6 100 80)" />
        </g>
        <path d={BRIM} transform="rotate(-6 100 80)" />
      </g>
    </svg>
  );
}

const BRIM = "M14 88 Q100 66 186 88 Q188 99 176 101 Q100 85 24 101 Q12 99 14 88 Z";
