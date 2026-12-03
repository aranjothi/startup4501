// Use the original web frame at the same size on every device. Auto margins
// center it when space permits; the viewport scrolls when it does not fit.
export default function PhoneViewport({ children }) {
  return <div className="phone-viewport"><div className="phone-fit">{children}</div></div>
}
