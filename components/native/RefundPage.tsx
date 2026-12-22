import LegalPage from "./LegalPage";

export default function RefundPage(props: { content: Record<string, unknown> }) {
  return <LegalPage {...props} kind="refund" />;
}
