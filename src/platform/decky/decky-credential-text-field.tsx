import { type CSSProperties } from "react";
export { DeckyTextField as DeckyCredentialTextField } from "./decky-text-field";

export function getDeckyCredentialTextFieldMaskStyle(): CSSProperties &
  { readonly WebkitTextSecurity: "disc" } {
  return {
    WebkitTextSecurity: "disc",
  } as CSSProperties & { readonly WebkitTextSecurity: "disc" };
}
