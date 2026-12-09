/** Null means no approved assessment is available. Never infer achievement from cart selection. */
export function DomainProgress({total, achieved}: {total: number; achieved: number | null}) {
 const known = achieved !== null && total > 0;
 const percent = known ? Math.round(Math.min(100, Math.max(0, (achieved ?? 0) / total * 100))) : 0;
 const label = total === 0 ? 'Chưa có mục tiêu' : known ? `${percent}%` : 'Chưa đánh giá';
 return <span className="ct-domain-progress"><span className="ct-progress-track" role={known ? 'progressbar' : undefined} aria-label={known ? 'Tỷ lệ mục tiêu đã đạt' : undefined} aria-valuenow={known ? percent : undefined} aria-valuemin={known ? 0 : undefined} aria-valuemax={known ? 100 : undefined}><span style={{width: `${percent}%`}} /></span><span className="ct-progress-label">{label}</span></span>;
}
