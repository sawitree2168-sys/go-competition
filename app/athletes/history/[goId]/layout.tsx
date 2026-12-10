import { TemplateSurface } from "@/components/templates/PageTemplates";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <TemplateSurface scope="profile">{children}</TemplateSurface>;
}
