import React from "react";
export default function Runner() {
  return (
    <svg
      viewBox="0 0 540 400"
      shapeRendering="crispEdges"
      aria-label="Pixel runner in shades and sneakers"
      role="img"
    >
      <defs>
        <pattern id="dots" width="6" height="6" patternUnits="userSpaceOnUse">
          <rect width="2" height="2" fill="#cdc6b9" />
        </pattern>
      </defs>
      <path fill="url(#dots)" d="M40 328h433v16H40zM90 344h274v9H90z" />
      <g fill="#bbb6aa">
        <path d="M26 105h22V94h18V82h36v12h16v11h23v4H26zM394 55h18V43h17V31h32v12h14v12h26v4H394z" />
        <path
          fill="#faf8ef"
          d="M52 105v-7h18V86h28v12h16v7M416 55v-8h17V35h24v12h14v8"
        />
      </g>
      <g fill="#201f1b">
        <path d="M12 324h510v4H12zM64 338h31v4H64zM410 343h50v4h-50zM114 356h13v4h-13zM32 171h118v5H32zM82 151h89v5H82zM5 196h80v5H5zM52 242h94v5H52zM96 259h47v4H96z" />
        {[
          [184, 58],
          [485, 170],
          [64, 279],
          [451, 287],
        ].map(([x, y]) => (
          <path
            key={x}
            transform={`translate(${x} ${y})`}
            d="M-3-12h6v9h9v6H3v9h-6V3h-9v-6h9z"
          />
        ))}
        <g transform="translate(110 60) scale(7)">
          <path d="M13 22h9v8h-4v3H8v-6h5zM26 22h6v3h7v7H26z" />
          <path
            stroke="#201f1b"
            strokeWidth="1.3"
            fill="#ff632d"
            d="M12 8h3V6h20v2h2v10h-2v5h-3v2H13v-2h-2v-7H8v2H6v3H1v-5h2v-2h2v-2h7zM37 19h4v-4h5v6h-2v2h-7z"
          />
          <path fill="#cc421b" d="M12 20h3v2h19v1h-3v1H14v-2h-2zM2 19h3v1H2z" />
          <path fill="#ffae73" d="M16 7h15v1H16zM13 9h2v3h-2zM42 16h3v1h-3z" />
          <path d="M14 11h26v4h-1v2h-1v1h-6v-1h-1v-3h-2v3h-1v1h-7v-1h-1v-3h-6zM28 20h4v-1h1v2h-5z" />
          <path
            fill="white"
            d="M22 13h2v1h-1v1h-1zM25 13h1v1h-1v1h-1v-1h1zM33 13h2v1h-1v1h-1z"
          />
          {["translate(2 25)", "translate(36 28)"].map((t, i) => (
            <g
              key={t}
              transform={t + (i ? " rotate(-28 4 4)" : " rotate(34 5 4)")}
            >
              <path
                stroke="#201f1b"
                strokeWidth="1.4"
                fill="#fffdf4"
                d="M0 0h6v3h3v2h3v4H0z"
              />
              <path fill="#fa5924" d="M1 1h4v3h3v2H1z" />
              <path d="M0 6h12v1H0zM4 2h3v1H4z" />
            </g>
          ))}
        </g>
        <path d="M24 312h9v-9h14v9h12v5H24zM73 303v-12h14v-10h17v9h10v11H92v6H73zM200 319h106v5H200z" />
      </g>
    </svg>
  );
}
