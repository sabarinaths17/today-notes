/** A phone: no window controls, no Tab key, and a keyboard that expects autocorrect. */
export const onPhone = typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);
