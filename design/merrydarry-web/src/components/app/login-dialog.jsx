import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/lib/auth";
import { Img } from "./common";

export function LoginDialog({ open, onOpenChange, next = "/home" }) {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError({ message: "이메일 형식을 확인해 주세요." });
    setBusy(true);
    setError(null);
    try {
      await login(email);
      onOpenChange(false);
      navigate(next);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) setError(null); }}>
      <DialogContent className="max-w-[420px]">
        <div className="grid size-16 place-items-center rounded-2xl bg-cream"><Img name="r-scarf" className="idle size-14" /></div>
        <DialogHeader>
          <DialogTitle>다시 오셨군요, 주인님</DialogTitle>
          <DialogDescription>채용할 때 쓴 이메일을 알려 주세요.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-2">
            <Label htmlFor="login-email">이메일</Label>
            <Input
              id="login-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => { setEmail(e.target.value); setError(null); }}
              aria-invalid={!!error}
              aria-describedby={error ? "login-err" : undefined}
            />
            {error && <p id="login-err" role="alert" className="text-[13px] text-destructive">{error.message}</p>}
          </div>
          <Button type="submit" size="lg" loading={busy}>{busy ? "루돌프 부르는 중" : "루돌프 호출하기"}</Button>
        </form>
        <p className="text-center text-[14px] text-muted-foreground">
          아직 루돌프가 없다면{" "}
          <Link to="/start" onClick={() => onOpenChange(false)} className="font-semibold text-brand-ink underline-offset-4 hover:underline">채용부터 진행해 주세요</Link>
        </p>
      </DialogContent>
    </Dialog>
  );
}
