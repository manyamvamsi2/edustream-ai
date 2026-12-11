'use client';

import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, ExternalLink, FileText } from 'lucide-react';

interface PdfViewerProps {
url: string;
title: string;
}

function getCloudinaryPageUrl(url: string, page: number): string {
if (!url || !url.includes('res.cloudinary.com') || !url.includes('/image/upload/')) {
return '';
}
const clean = url.split('#')[0].split('?')[0];
const withPage = clean.replace('/image/upload/', `/image/upload/pg_${page},f_auto,q_auto,w_1200/`);
if (/\.pdf$/i.test(withPage)) {
return withPage.replace(/\.pdf$/i, '.jpg');
}
return `${withPage}.jpg`;
}

export default function PdfViewer({ url, title }: PdfViewerProps) {
const [page, setPage] = useState(1);
const [maxPage, setMaxPage] = useState<number | null>(null);
const [imgFailed, setImgFailed] = useState(false);
const [loadFailed, setLoadFailed] = useState(false);

useEffect(() => {
setPage(1);
setMaxPage(null);
setImgFailed(false);
setLoadFailed(false);
if (!url) {
setLoadFailed(true);
return;
}
let cancelled = false;
fetch(url, { method: 'HEAD' })
.then((res) => {
if (cancelled) return;
const ct = res.headers.get('content-type') || '';
if (!res.ok || ct.includes('application/json')) {
setLoadFailed(true);
}
})
.catch(() => {});
return () => {
cancelled = true;
};
}, [url]);

if (!url || loadFailed) {
return (
<div className="w-full p-8 flex flex-col items-center justify-center gap-4 bg-slate-950/60 text-center min-h-[280px]">
<div className="w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
<FileText className="w-6 h-6 text-indigo-400" />
</div>
<div className="space-y-1">
<p className="text-sm font-semibold text-white">Inline PDF preview is unavailable for this file.</p>
<p className="text-xs text-slate-400">Open the PDF in a new tab or download it directly.</p>
</div>
{url && (
<div className="flex items-center gap-3">
<a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors">
<ExternalLink className="w-3.5 h-3.5" />
Open PDF
</a>
<a href={url} download className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors border border-slate-700">
<Download className="w-3.5 h-3.5" />
Download
</a>
</div>
)}
</div>
);
}

const pageImageUrl = !imgFailed ? getCloudinaryPageUrl(url, page) : '';
const iframeUrl = url.includes('#') ? url : `${url}#toolbar=1`;

if (pageImageUrl) {
return (
<div className="w-full h-[460px] bg-slate-950 flex flex-col">
<div className="px-4 py-2 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-xs text-slate-300 shrink-0">
<div className="flex items-center gap-2">
<button
type="button"
disabled={page <= 1}
onClick={() => setPage((p) => Math.max(1, p - 1))}
className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:pointer-events-none text-slate-200 font-medium transition-colors"
>
<ChevronLeft className="w-3.5 h-3.5" />
Prev
</button>
<span className="px-2 font-semibold text-slate-200">
Page {page}{maxPage ? ` / ${maxPage}` : ''}
</span>
<button
type="button"
disabled={maxPage !== null && page >= maxPage}
onClick={() => setPage((p) => p + 1)}
className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:pointer-events-none text-slate-200 font-medium transition-colors"
>
Next
<ChevronRight className="w-3.5 h-3.5" />
</button>
</div>
<div className="flex items-center gap-2">
<a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium transition-colors">
<ExternalLink className="w-3.5 h-3.5" />
Open PDF
</a>
<a href={url} download className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium transition-colors">
<Download className="w-3.5 h-3.5" />
Download
</a>
</div>
</div>
<div className="flex-1 overflow-auto flex items-start justify-center p-4 bg-slate-900/50">
<img
key={pageImageUrl}
src={pageImageUrl}
alt={`${title} - Page ${page}`}
onError={() => {
if (page > 1) {
setMaxPage(page - 1);
setPage(page - 1);
} else {
setImgFailed(true);
}
}}
className="max-w-full h-auto rounded shadow-lg bg-white"
/>
</div>
</div>
);
}

return (
<div className="w-full h-[460px] bg-slate-950">
<iframe
key={iframeUrl}
src={iframeUrl}
onError={() => setLoadFailed(true)}
className="w-full h-full border-none"
title={title}
/>
</div>
);
}
