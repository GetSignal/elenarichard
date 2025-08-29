"use client"

import { useState, useMemo } from "react"
import { CalendarDays, Clock, Mail, Phone, User2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

function generateSlots() {
  const slots: string[] = []
  for (let h = 9; h <= 16; h++) {
    for (let m of [0, 30]) {
      const hh = String(h).padStart(2, "0")
      const mm = String(m).padStart(2, "0")
      slots.push(`${hh}:${mm}`)
    }
  }
  return slots
}

export default function BookPage() {
  const [date, setDate] = useState<string>("")
  const [time, setTime] = useState<string>("09:00")
  const [name, setName] = useState<string>("")
  const [email, setEmail] = useState<string>("")
  const [phone, setPhone] = useState<string>("")
  const [submitting, setSubmitting] = useState(false)

  const slots = useMemo(() => generateSlots(), [])

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!date || !time || !email || !name) return alert("Please fill name, email, date and time.")
    setSubmitting(true)
    try {
      const startISO = new Date(`${date}T${time}:00`).toISOString()
      const end = new Date(`${date}T${time}:00`)
      end.setMinutes(end.getMinutes() + 30)
      const endISO = end.toISOString()

      const res = await fetch("/api/checkout/booking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ startISO, endISO, name, email, phone })
      })
      const data = await res.json()
      if (data.authorization_url) {
        window.location.href = data.authorization_url
      } else {
        alert("Unable to start payment. Please try again.")
      }
    } catch (err) {
      console.error(err)
      alert("Something went wrong.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="space-y-6">
      <h2 className="text-2xl font-semibold">Book Consultation</h2>
      <Card>
        <CardHeader>
          <CardTitle>30‑minute consultation • ₦15,000 + VAT</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="col-span-1">
              <Label htmlFor="name" className="flex items-center gap-2"><User2 className="h-4 w-4" /> Full name</Label>
              <Input id="name" placeholder="Jane Doe" value={name} onChange={e => setName(e.target.value)} />
            </div>
            <div className="col-span-1">
              <Label htmlFor="email" className="flex items-center gap-2"><Mail className="h-4 w-4" /> Email</Label>
              <Input id="email" type="email" placeholder="jane@example.com" value={email} onChange={e => setEmail(e.target.value)} />
            </div>
            <div className="col-span-1">
              <Label htmlFor="phone" className="flex items-center gap-2"><Phone className="h-4 w-4" /> Phone</Label>
              <Input id="phone" placeholder="+234 801 234 5678" value={phone} onChange={e => setPhone(e.target.value)} />
            </div>
            <div className="col-span-1">
              <Label htmlFor="date" className="flex items-center gap-2"><CalendarDays className="h-4 w-4" /> Date (Mon–Sat)</Label>
              <Input id="date" type="date" value={date} onChange={e => setDate(e.target.value)} />
            </div>
            <div className="col-span-1">
              <Label htmlFor="time" className="flex items-center gap-2"><Clock className="h-4 w-4" /> Time</Label>
              <select id="time" className="h-11 w-full rounded-2xl border border-gray-300 px-3" value={time} onChange={e => setTime(e.target.value)}>
                {slots.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="col-span-1 md:col-span-2">
              <Button type="submit" disabled={submitting}>{submitting ? "Starting Paystack..." : "Proceed to Paystack"}</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </section>
  )
}
