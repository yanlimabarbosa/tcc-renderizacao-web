"use client";

import { useState } from "react";

export function InteractionProbe({ code, label }: { code: string; label: string }) {
  const [count, setCount] = useState(0);

  return (
    <button
      type="button"
      className="interaction-probe"
      data-tcc-interaction-probe="true"
      data-tcc-interaction-count={count}
      aria-label={`Controle de interacao ${label}`}
      title={label}
      onClick={() => setCount((currentCount) => currentCount + 1)}
    >
      <span>{code}</span>
      <strong>{count}</strong>
    </button>
  );
}
