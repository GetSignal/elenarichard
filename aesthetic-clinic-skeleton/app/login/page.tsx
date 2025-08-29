"use client"

import { signIn } from "next-auth/react"
import { Button } from "@/components/ui/button"

export default function LoginPage() {
  return (
    <section className="space-y-4">
      <h2 className="text-2xl font-semibold">Sign in</h2>
      <div className="flex gap-3">
        <Button variant="outline" onClick={() => signIn("google")}>Continue with Google</Button>
        <Button variant="outline" onClick={() => signIn("apple")}>Continue with Apple</Button>
      </div>
    </section>
  )
}
