/* =====================================================================
   DriveEase – react-components.jsx
   Demonstrates React.js Curriculum Concepts:
   - Intro to React.js & JSX (vs plain JS React.createElement)
   - Functional Components & Class Components
   - Passing Data via Props & Prop Defaults
   - Reusable UI Components (RatingStars, FilterPill, ReviewCard, ActionButton)
   - React Hooks (useState, useEffect) + Fetch API integration
   ===================================================================== */

const { useState, useEffect } = React;

/* ── 1. Reusable Functional Component: RatingStars (Props) ── */
function RatingStars({ rating = 5 }) {
    const filled = Math.max(0, Math.min(5, Math.round(Number(rating) || 5)));
    const stars = '★'.repeat(filled) + '☆'.repeat(5 - filled);
    return (
        <span className="react-stars" aria-label={`${filled} out of 5 stars`}>
            {stars}
        </span>
    );
}

/* ── 2. Reusable Functional Component: ActionButton (Props) ── */
function ActionButton({ href, label, variant = 'primary', onClick }) {
    const cls = variant === 'outline' ? 'btn btn-outline btn-small' : 'btn btn-primary btn-small';
    if (href) {
        return <a className={cls} href={href}>{label}</a>;
    }
    return <button type="button" className={cls} onClick={onClick}>{label}</button>;
}

/* ── 3. Reusable Functional Component: FilterPill (Props + Event) ── */
function FilterPill({ label, active, onClick }) {
    return (
        <button
            type="button"
            className={`filter ${active ? 'active' : ''}`}
            onClick={onClick}
        >
            {label}
        </button>
    );
}

/* ── 4. Reusable Functional Component: ReviewCard (Props) ── */
function ReviewCard({ author, vehicleName, rating, comment, date }) {
    const initials = String(author || 'U')
        .split(' ')
        .map(w => w[0])
        .join('')
        .toUpperCase()
        .slice(0, 2);

    return (
        <article className="react-review-card">
            <div className="react-review-head">
                <div className="react-review-author">
                    <span className="react-avatar">{initials}</span>
                    <div>
                        <strong>{author}</strong>
                        <small>{vehicleName}</small>
                    </div>
                </div>
                <RatingStars rating={rating} />
            </div>
            <p className="react-review-comment">"{comment}"</p>
            <div className="react-review-foot">
                <span>Verified Ride</span>
                <span>{date}</span>
            </div>
        </article>
    );
}

/* ── 5. Class Component: FleetOverviewBanner (Props) ── */
class FleetOverviewBanner extends React.Component {
    render() {
        const { summary, formatMoney } = this.props;
        return (
            <div className="react-fleet-banner">
                <div>
                    <span className="react-pill-tag">LIVE FLEET SNAPSHOT</span>
                    <h3>{summary.availableCount} of {summary.totalVehicles} vehicles ready to ride</h3>
                    <p>
                        Avg daily rate: <strong>{formatMoney(summary.avgRate)}</strong> &bull;
                        Drivers speak: <strong>{(summary.driverLanguages || ['Hindi', 'English']).join(', ')}</strong>
                    </p>
                </div>
                <ActionButton href="vehicles.html" label="Explore Full Fleet →" variant="primary" />
            </div>
        );
    }
}

/* ── 6. Functional Component: QuickTripEstimator (State + Props) ── */
function QuickTripEstimator({ vehicles, driverRate, formatMoney }) {
    const bookable = vehicles.filter(v => v.isBookable);
    const defaultId = bookable.length ? bookable[0].id : (vehicles[0] ? vehicles[0].id : '');

    const [selectedId, setSelectedId] = useState(defaultId);
    const [days, setDays] = useState(2);
    const [withDriver, setWithDriver] = useState(false);

    const activeVehicle = vehicles.find(v => v.id === selectedId) || bookable[0] || vehicles[0];
    if (!activeVehicle) return null;

    const estimatedTotal = activeVehicle.total(days, withDriver);
    const safetyNote = typeof activeVehicle.getSafetyNote === 'function'
        ? activeVehicle.getSafetyNote()
        : 'Verified safety check completed.';

    return (
        <div className="react-estimator-card">
            <div className="react-estimator-head">
                <div>
                    <p className="eyebrow">INSTANT QUOTE CALCULATOR</p>
                    <h3>Plan your trip cost</h3>
                </div>
                <span className={`status ${activeVehicle.status}`}>{activeVehicle.statusLabel}</span>
            </div>

            <div className="react-estimator-grid">
                <label>
                    <span>Vehicle</span>
                    <select value={activeVehicle.id} onChange={e => setSelectedId(e.target.value)}>
                        {vehicles.map(v => (
                            <option key={v.id} value={v.id} disabled={!v.isBookable}>
                                {v.name} — {formatMoney(v.rate)}/day {!v.isBookable ? `(${v.statusLabel})` : ''}
                            </option>
                        ))}
                    </select>
                </label>

                <label>
                    <span>Days ({days} {days === 1 ? 'day' : 'days'})</span>
                    <input
                        type="range"
                        min="1"
                        max="15"
                        value={days}
                        onChange={e => setDays(Number(e.target.value))}
                    />
                </label>

                <label className="react-checkbox-row">
                    <input
                        type="checkbox"
                        checked={withDriver}
                        onChange={e => setWithDriver(e.target.checked)}
                    />
                    <span>Add Verified Driver (+{formatMoney(driverRate)}/day)</span>
                </label>
            </div>

            <div className="react-estimator-foot">
                <div>
                    <div className="react-safety-note">✓ {safetyNote}</div>
                    <div className="react-est-total">
                        Estimated Total: <strong>{formatMoney(estimatedTotal)}</strong>
                    </div>
                </div>
                <ActionButton
                    href={`booking.html?vehicle=${encodeURIComponent(activeVehicle.id)}${withDriver ? '&driver=1' : ''}`}
                    label="Book This Trip →"
                    variant="primary"
                />
            </div>
        </div>
    );
}

/* ── 7. Root Component: DriveEaseReactShowcase ── */
function DriveEaseReactShowcase() {
    const DE = window.DriveEase || {};
    const API = window.DriveEaseAPI || {};
    const formatMoney = DE.formatMoney || (n => '₹' + Number(n || 0).toLocaleString('en-IN'));
    const driverRate = DE.DRIVER_RATE || 800;

    const [reviews, setReviews] = useState([]);
    const [loadingReviews, setLoadingReviews] = useState(true);
    const [reviewFilter, setReviewFilter] = useState('all');

    const vehicles = DE.VehicleStore ? DE.VehicleStore.getAll() : [];
    const summary = DE.FleetAnalytics ? DE.FleetAnalytics.getFleetSummary() : {
        totalVehicles: vehicles.length,
        availableCount: vehicles.filter(v => v.isBookable).length,
        avgRate: 1800,
        driverLanguages: ['Hindi', 'English']
    };

    useEffect(() => {
        let active = true;
        async function loadReviews() {
            try {
                const data = API.fetchGet ? await API.fetchGet('reviews') : [];
                if (active && Array.isArray(data)) {
                    setReviews(data);
                }
            } catch (err) {
                console.warn('[ReactShowcase] Failed to fetch reviews:', err);
            } finally {
                if (active) setLoadingReviews(false);
            }
        }
        loadReviews();
        return () => { active = false; };
    }, []);

    const filteredReviews = reviewFilter === 'all'
        ? reviews
        : reviews.filter(r => r.category === reviewFilter);

    return (
        <div className="container">
            {/* Class Component receiving FleetAnalytics props */}
            <FleetOverviewBanner summary={summary} formatMoney={formatMoney} />

            {/* Stateful Functional Component */}
            <QuickTripEstimator
                vehicles={vehicles}
                driverRate={driverRate}
                formatMoney={formatMoney}
            />

            {/* Customer Reviews powered by Fetch API + Reusable JSX Components */}
            <div className="react-reviews-header">
                <div>
                    <p className="eyebrow">CUSTOMER REVIEWS</p>
                    <h2>Trusted by riders across the city</h2>
                </div>
                <div className="react-filter-pills">
                    <FilterPill
                        label="All Rides"
                        active={reviewFilter === 'all'}
                        onClick={() => setReviewFilter('all')}
                    />
                    <FilterPill
                        label="Cars & SUVs"
                        active={reviewFilter === 'four-wheeler'}
                        onClick={() => setReviewFilter('four-wheeler')}
                    />
                    <FilterPill
                        label="Bikes & Scooters"
                        active={reviewFilter === 'two-wheeler'}
                        onClick={() => setReviewFilter('two-wheeler')}
                    />
                </div>
            </div>

            {loadingReviews ? (
                <p className="muted">Loading verified customer reviews…</p>
            ) : (
                <div className="react-reviews-grid">
                    {filteredReviews.map(rev => (
                        <ReviewCard
                            key={rev.id}
                            author={rev.author}
                            vehicleName={rev.vehicleName}
                            rating={rev.rating}
                            comment={rev.comment}
                            date={rev.date}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}

/* ── Mount React App ── */
(function mountDriveEaseReact() {
    const rootEl = document.getElementById('reactFleetShowcase');
    if (!rootEl || typeof ReactDOM === 'undefined') return;
    if (typeof ReactDOM.createRoot === 'function') {
        ReactDOM.createRoot(rootEl).render(<DriveEaseReactShowcase />);
    } else {
        ReactDOM.render(<DriveEaseReactShowcase />, rootEl);
    }
})();
