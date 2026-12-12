const PATHS = {
  "zoom-in": (
    <>
      <circle cx="7" cy="7" r="4.5" />
      <path d="M10.6 10.6 14 14" />
      <path d="M5 7h4M7 5v4" />
    </>
  ),
  "zoom-out": (
    <>
      <circle cx="7" cy="7" r="4.5" />
      <path d="M10.6 10.6 14 14" />
      <path d="M5 7h4" />
    </>
  ),
  fit: (
    <>
      <path d="M2 6V3a1 1 0 0 1 1-1h3" />
      <path d="M14 6V3a1 1 0 0 0-1-1h-3" />
      <path d="M2 10v3a1 1 0 0 0 1 1h3" />
      <path d="M14 10v3a1 1 0 0 1-1 1h-3" />
    </>
  ),
  undo: (
    <>
      <path d="M4 7h7.5a3.5 3.5 0 0 1 0 7H8" />
      <path d="M7 3 3.5 7 7 11" />
    </>
  ),
  redo: (
    <>
      <path d="M12 7H4.5a3.5 3.5 0 0 0 0 7H8" />
      <path d="M9 3l3.5 4L9 11" />
    </>
  ),
  rotate: (
    <>
      <path d="M13.5 8a5.5 5.5 0 1 1-1.7-4" />
      <path d="M13.5 2.5V6H10" />
    </>
  ),
  flip: (
    <>
      <path d="M8 2v12" />
      <path d="M5.5 4.5 2 8l3.5 3.5z" />
      <path d="M10.5 4.5 14 8l-3.5 3.5z" />
    </>
  ),
  note: (
    <>
      <path d="M3 3.5h9.5v6.2L9 13.5H3z" />
      <path d="M9 13.5V9.7h3.5" />
    </>
  ),
  duplicate: (
    <>
      <rect x="2" y="2" width="8.5" height="8.5" rx="1.5" />
      <rect x="5.5" y="5.5" width="8.5" height="8.5" rx="1.5" />
    </>
  ),
  trash: (
    <>
      <path d="M2.5 4.5h11" />
      <path d="M6 4.5V2.8h4v1.7" />
      <path d="M4.5 4.5 5 13.2h6l.5-8.7" />
      <path d="M6.8 7v4M9.2 7v4" />
    </>
  ),
  close: <path d="M4 4l8 8M12 4l-8 8" />,
  chevron: <path d="M4 6l4 4 4-4" />,
  sun: (
    <>
      <circle cx="8" cy="8" r="3" />
      <path d="M8 1.5v1.2M8 13.3v1.2M1.5 8h1.2M13.3 8h1.2" />
      <path d="M3.4 3.4l.9.9M11.7 11.7l.9.9M12.6 3.4l-.9.9M4.3 11.7l-.9.9" />
    </>
  ),
  moon: <path d="M13 9.7A5.5 5.5 0 0 1 6.3 3a5.5 5.5 0 1 0 6.7 6.7z" />,
  keyboard: (
    <>
      <rect x="1.5" y="4" width="13" height="8" rx="1.5" />
      <path d="M4 6.5h.01M6.5 6.5h.01M9 6.5h.01M11.5 6.5h.01M4 9.5h8" />
    </>
  ),
  folder: (
    <>
      <path d="M2 7.5V4a1 1 0 0 1 1-1h4.5l1.5-1.5h5a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-12a1 1 0 0 1-1-1z" />
    </>
  ),
  file: (
    <>
      <path d="M14 3v4a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" />
    </>
  ),
  save: (
    <>
      <path d="M15 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V6l-4-4z" />
      <path d="M12 17v-5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v5" />
    </>
  ),
  export: (
    <>
      <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
      <path d="M8 8l4 4 4-4" />
    </>
  ),
  import: (
    <>
      <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
      <path d="M16 8l-4 4-4-4" />
    </>
  ),
  play: <path d="M5 3v10l7-5z" />,
  stop: <rect x="5" y="3" width="10" height="10" rx="1" />,
  pause: (
    <>
      <rect x="5" y="3" width="4" height="10" />
      <rect x="11" y="3" width="4" height="10" />
    </>
  ),
  step: (
    <>
      <rect x="5" y="3" width="4" height="10" />
      <path d="M11 3v10l5-5z" />
    </>
  ),
  terminal: (
    <>
      <path d="M4 4h16" />
      <path d="M4 12h16" />
      <path d="M4 20h16" />
      <path d="M8 4v16" />
    </>
  ),
  library: (
    <>
      <path d="M4 4h16v12H4z" />
      <path d="M8 4v12" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 8v4M12 16h.01" />
    </>
  ),
  bug: (
    <>
      <path d="M8 3a2 2 0 0 1 2 2v2H8V5a2 2 0 0 1 2-2z" />
      <path d="M14 9V7a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
      <path d="M6 17v-2a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
      <path d="M6 11h2a2 2 0 0 0 2 2v2" />
    </>
  ),
  wave: (
    <>
      <path d="M2 12c3-6 6-6 9 0s6 6 9 0" />
    </>
  ),
  sine: (
    <>
      <path d="M2 12c3-6 6-6 9 0s6 6 9 0" />
    </>
  ),
  square: (
    <>
      <path d="M2 6h2v12H2zM8 6h2v12H8zM14 6h2v12H14z" />
    </>
  ),
  triangle: (
    <>
      <path d="M2 18l6-12 6 12z" />
    </>
  ),
};

export function Icon({ name, style }: { name: keyof typeof PATHS; style?: React.CSSProperties }) {
  return (
    <svg
      className="cb-icon"
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={style}
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}

export default Icon;