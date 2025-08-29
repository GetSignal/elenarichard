"use client"

import { useEffect, useState, useMemo } from "react"
import Image from "next/image"
import { ShoppingCart, PackageOpen } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useCart } from "@/components/cart-provider"

type Product = {
  id: string
  name: string
  description: string
  priceNGN: number
  images: string[]
  slug: string
  stock: number
}

export default function ShopPage() {
  const [loading, setLoading] = useState(true)
  const [items, setItems] = useState<Product[]>([])
  const { cart, add, clear } = useCart()

  useEffect(() => {
    fetch("/api/products").then(r => r.json()).then(d => {
      setItems(d.products || [])
      setLoading(false)
    })
  }, [])

  const subtotal = useMemo(() =>
    items.reduce((sum, p) => sum + (cart[p.id] ? p.priceNGN * cart[p.id] : 0), 0)
  , [items, cart])

  const tax = Math.round(subtotal * 0.075)
  const total = subtotal + tax

  async function checkout() {
    const email = prompt("Enter your email for the order")
    if (!email) return

    const itemsArr = Object.entries(cart).map(([pid, qty]) => ({ productId: pid, qty }))
    if (itemsArr.length === 0) return

    const resCreate = await fetch("/api/orders/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, items: itemsArr })
    })
    const created = await resCreate.json()
    if (!created.orderId) return alert("Could not create order.")

    const resInit = await fetch("/api/checkout/order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId: created.orderId, email })
    })
    const data = await resInit.json()
    if (data.authorization_url) {
      clear() // clear local cart after handing off to Paystack
      window.location.href = data.authorization_url
    } else {
      alert("Unable to start payment. Please try again.")
    }
  }

  return (
    <section className="space-y-6">
      <h2 className="text-2xl font-semibold">Shop</h2>

      {loading ? <p>Loading...</p> : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map(p => (
            <Card key={p.id}>
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  <span>{p.name}</span>
                  <span className="text-base font-medium">₦{p.priceNGN.toLocaleString()}</span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="relative w-full h-40 mb-3 overflow-hidden rounded-xl bg-gray-100">
                  <Image src={p.images?.[0] || "https://picsum.photos/seed/3/640/480"} alt={p.name} fill sizes="(max-width:768px) 100vw, 33vw" className="object-cover" />
                </div>
                <p className="text-sm text-gray-600 mb-3">{p.description}</p>
                <Button onClick={() => add(p.id, 1)} className="w-full" variant="outline">
                  <ShoppingCart className="h-4 w-4 mr-2" /> Add to cart
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <div className="rounded-2xl border p-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <PackageOpen className="h-5 w-5" />
          <div>
            <p className="text-sm">Subtotal: ₦{subtotal.toLocaleString()} • VAT (7.5%): ₦{tax.toLocaleString()}</p>
            <p className="font-medium">Total: ₦{total.toLocaleString()}</p>
          </div>
        </div>
        <Button onClick={checkout} disabled={subtotal === 0}>
          Proceed to Paystack
        </Button>
      </div>
    </section>
  )
}
