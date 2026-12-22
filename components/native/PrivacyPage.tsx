import LegalPage from "./LegalPage";

export default function PrivacyPage(props: { content: Record<string, unknown> }) {
  return <LegalPage {...props} kind="privacy" />;
}
