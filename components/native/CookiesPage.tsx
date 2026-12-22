import LegalPage from "./LegalPage";

export default function CookiesPage(props: { content: Record<string, unknown> }) {
  return <LegalPage {...props} kind="cookies" />;
}
