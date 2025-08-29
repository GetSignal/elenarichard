"use client"

import { createContext, useContext, useEffect, useMemo, useState } from "react"
import { useSession } from "next-auth/react"

type Cart = Record<string, number>

type CartCtx = {
  cart: Cart
  add: (productId: string, qty?: number) => void
  remove: (productId: string, qty?: number) => void
  setQty: (productId: string, qty: number) => void
  clear: () => void
}

const Ctx = createContext<CartCtx | null>(null)

function mergeCarts(a: Cart, b: Cart): Cart {
  const out: Cart = { ...a }
  for (const [k, v] of Object.entries(b)) out[k] = (out[k] || 0) + v
  return out
}

export default function CartProvider({ children }: { children: React.ReactNode }) {
  const { data: session } = useSession()
  const [cart, setCart] = useState<Cart>({})
  const lsKey = "clinic_cart_v1"

  // Load from localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem(lsKey)
      if (raw) setCart(JSON.parse(raw))
    } catch {}
  }, [])

  // If signed in, attempt to fetch server cart, then merge with local and push back to server
  useEffect(() => {
    const sync = async () => {
      if (!session?.user) return
      try {
        const res = await fetch("/api/cart")
        if (res.ok) {
          const serverCart = (await res.json())?.items || {}
          const merged = mergeCarts(serverCart, cart)
          setCart(merged)
          // push merged to server
          await fetch("/api/cart", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ items: merged })
          })
        }
      } catch {}
    }
    sync()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.user?.id])

  // Persist to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(lsKey, JSON.stringify(cart))
    } catch {}
  }, [cart])

  const api: CartCtx = useMemo(() => ({
    cart,
    add: (id, qty = 1) => setCart(prev => ({ ...prev, [id]: (prev[id] || 0) + qty })),
    remove: (id, qty = 1) => setCart(prev => {
      const next = { ...prev }
      next[id] = Math.max(0, (next[id] || 0) - qty)
      if (next[id] === 0) delete next[id]
      return next
    }),
    setQty: (id, qty) => setCart(prev => {
      const next = { ...prev }
      if (qty <= 0) delete next[id]
      else next[id] = qty
      return next
    }),
    clear: () => setCart({})
  }), [cart])

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>
}

export function useCart() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>")
  return ctx
}
