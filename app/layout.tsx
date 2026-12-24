import "@fontsource-variable/inter/index.css";
import "@fontsource-variable/playfair-display/index.css";
import "./globals.css";
import Sidebar from "../components/sidebar";
export const metadata = {
  title: "ReWear AI — Your intelligent wardrobe",
  description: "Explore an editorial wardrobe and daily outfit ideas.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Sidebar />
        <main>{children}</main>
      </body>
    </html>
  );
}
