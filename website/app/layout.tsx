import type {Metadata, Viewport} from 'next';
import {Header,Footer} from '@/components/shell';
import {siteUrl} from '@/lib/config';
import './globals.css';
export const metadata:Metadata={metadataBase:new URL(siteUrl),title:{default:'RuleLoop — The art of choosing well',template:'%s — RuleLoop'},description:'Before another subscription renews, revisit what you hoped for, what actually changed, and what to try next.',robots:{index:false,follow:false},openGraph:{title:'RuleLoop — The art of choosing well',description:'A little more evidence. A better next decision.',type:'website',images:[{url:'/opengraph-image.png',width:1200,height:630}]}};
export const viewport:Viewport={width:'device-width',initialScale:1,themeColor:'#f6f0e6'};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="en"><body><Header/>{children}<Footer/></body></html>}
