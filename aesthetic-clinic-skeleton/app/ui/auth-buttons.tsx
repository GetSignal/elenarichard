"use client"

import { useSession, signIn, signOut } from "next-auth/react"
import { Button } from "@/components/ui/button"

export default function AuthButtons() {
  const { data: session, status } = useSession()

  if (status === "loading") return <span>…</span>

  if (session?.user) {
    return (
      <div className="flex items-center gap-2">
        <span className="text-gray-600">Hi, {session.user.name || session.user.email}</span>
        <Button variant="outline" onClick={() => signOut()}>Sign out</Button>
      </div>
    )
  }
  return (
    <div className="flex items-center gap-2">
      <Button variant="outline" onClick={() => signIn("google")}>Sign in with Google</Button>
      <Button variant="outline" onClick={() => signIn("apple")}>Apple</Button>
    </div>
  )
}
