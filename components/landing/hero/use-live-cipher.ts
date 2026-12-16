"use client";

import { useEffect, useRef, useState } from "react";
import { arrayBufferToBase64 } from "@/lib/crypto/utils";
import { encryptSecret } from "@/lib/secrets/crypto";
import { DEMO_START, DEMO_TYPED_SUFFIX } from "./demo-data";

const DEMO_CONTEXT = {
  orgId: "demo",
  projectId: "demo",
  envId: "demo",
  secretId: "demo",
};

/**
 * Encrypts whatever the visitor types with the same function the app uses,
 * under a key made in this tab and never stored. Nothing is sent anywhere.
 */
export function useLiveCipher() {
  const [value, setValue] = useState(DEMO_START.value);
  const [cipher, setCipher] = useState({
    encryptedValue: DEMO_START.encryptedValue,
    iv: DEMO_START.iv,
  });
  const demoKey = useRef<string | null>(null);
  const latest = useRef(0);
  const touched = useRef(false);

  const update = async (next: string) => {
    setValue(next);
    const run = ++latest.current;
    demoKey.current ??= arrayBufferToBase64(
      crypto.getRandomValues(new Uint8Array(32)).buffer
    );
    const result = await encryptSecret(next, demoKey.current, DEMO_CONTEXT);
    // Keystrokes can resolve out of order. Only the newest one wins.
    if (run === latest.current) {
      setCipher({
        encryptedValue: result.encryptedValue,
        iv: result.encryptedValueIV,
      });
    }
  };

  // Finish the half-typed passphrase once, unless the visitor gets there first.
  const updateRef = useRef(update);
  useEffect(() => {
    updateRef.current = update;
  });
  useEffect(() => {
    const full = DEMO_START.value + DEMO_TYPED_SUFFIX;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let length = reduced ? full.length - 1 : DEMO_START.value.length;
    let timer = setTimeout(function type() {
      if (touched.current) return;
      length += 1;
      updateRef.current(full.slice(0, length));
      if (length < full.length) {
        timer = setTimeout(type, full[length] === " " ? 190 : 85);
      }
    }, reduced ? 0 : 1900);
    return () => clearTimeout(timer);
  }, []);

  return {
    value,
    cipher,
    onChange: (next: string) => {
      touched.current = true;
      void update(next);
    },
    stopDemo: () => {
      touched.current = true;
    },
  };
}
