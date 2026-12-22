import LegalPage from "./LegalPage";

export default function TermsPage(props: { content: Record<string, unknown> }) {
  return <LegalPage {...props} kind="terms" />;
}
