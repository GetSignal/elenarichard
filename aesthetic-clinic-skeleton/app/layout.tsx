import Link from "next/link"
import Providers from "./providers"
import CartProvider from "@/components/cart-provider"
import AuthButtons from "./ui/auth-buttons"
import "./globals.css"

export const metadata = { title: "Aesthetic Clinic" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>
          <CartProvider>
            <div className="container">
              <header className="flex items-center justify-between mb-6">
                <h1 className="text-xl font-semibold">Aesthetic Clinic</h1>
                <nav className="flex items-center gap-4 text-sm">
                  <Link href="/">Home</Link>
                  <Link href="/book">Book</Link>
                  <Link href="/shop">Shop</Link>
                  <AuthButtons />
                </nav>
              </header>
              <main>{children}</main>
            </div>
          </CartProvider>
        </Providers>
      </body>
    </html>
  );
}
