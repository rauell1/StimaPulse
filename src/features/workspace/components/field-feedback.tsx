"use client";
import { createContext, useContext, useEffect, useId, useRef } from "react";
export const FieldErrorsContext = createContext<Record<string,string>>({});
export function FieldError({ name }: { name: string }) {
  const errors = useContext(FieldErrorsContext);
  const message = errors[name]; const id = useId(); const element = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const control = element.current?.closest("label")?.querySelector("input,select,textarea");
    if (!control) return;
    const descriptions = (control.getAttribute("aria-describedby") ?? "").split(" ").filter(value => value && value !== id);
    if (message) { control.setAttribute("aria-invalid","true"); descriptions.push(id); }
    else control.removeAttribute("aria-invalid");
    if (descriptions.length) control.setAttribute("aria-describedby",descriptions.join(" ")); else control.removeAttribute("aria-describedby");
  }, [message,id]);
  // The explicit description announces the error without changing the field's name.
  return <span ref={element} id={id} className="field-error" aria-hidden="true" hidden={!message}>{message}</span>;
}
