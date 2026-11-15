'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRef, useState } from 'react';
export function Header() {
  const path = usePathname();
  const [open,setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const links = <><Link href="/#method">The method</Link><Link href="/#try">Try a loop</Link><Link href="/pricing" aria-current={path==='/pricing'?'page':undefined}>Pricing</Link></>;
  return <><a className="skip" href="#main">Skip to content</a><header className="header" onKeyDown={e=>{if(e.key==='Escape'){setOpen(false);toggle.current?.focus();}}}><div className="container nav"><Link className="wordmark" href="/" onClick={()=>setOpen(false)}>RuleLoop</Link><nav className="nav-links" aria-label="Primary">{links}</nav><Link className="nav-cta" href="/waitlist?source=home">Join the waitlist ↗</Link><button ref={toggle} className="menu-toggle" aria-label={open?'Close menu':'Open menu'} aria-controls="mobile-menu" aria-expanded={open} onClick={()=>setOpen(!open)}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" style={{margin:'auto'}} aria-hidden="true"><path d={open?'M6 6l12 12M6 18L18 6':'M5 7h14M5 12h14M5 17h14'}/></svg></button></div><nav id="mobile-menu" className="container mobile-menu" aria-label="Mobile" hidden={!open} onClick={()=>setOpen(false)}>{links}<Link href="/waitlist?source=home">Join the waitlist</Link></nav></header></>;
}
export function Footer(){return <footer className="footer container"><div className="footer-top"><div><Link className="wordmark" href="/">RuleLoop</Link><p>A little more evidence.<br/>A better next decision.</p></div><nav className="footer-links" aria-label="Footer"><Link href="/#method">Method</Link><Link href="/pricing">Pricing</Link><Link href="/waitlist">Waitlist</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link></nav></div><div className="footer-bottom"><span>© 2026 RuleLoop</span><span>Early access · Built for more considered choices.</span></div></footer>}
export function JoinBand(){return <section className="join-band"><div className="container"><div><p className="eyebrow">A considered next step</p><h2>Make your next renewal intentional.</h2><p>Join the early-access list. No payment. No commitment.</p></div><Link className="btn" href="/waitlist?source=home">Join the waitlist <span aria-hidden="true">↗</span></Link></div></section>}
