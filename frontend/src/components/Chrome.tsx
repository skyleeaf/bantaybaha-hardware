export function NoticeBar() {
  return (
    <div className="bg-ink text-paper">
      <div className="shell flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
        <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-tone-amber" aria-hidden="true" />
        <p className="text-[10px] font-semibold uppercase leading-relaxed tracking-[0.14em] text-paper/75">
          Academic prototype
          <span className="mx-2 text-paper/30" aria-hidden="true">
            /
          </span>
          <span className="font-normal normal-case tracking-[0.02em] text-paper/65">
            Sensor readings and forecasts are decision-support outputs, not official road-closure orders.
          </span>
        </p>
      </div>
    </div>
  );
}

export function Footer({ onGoMethod }: { onGoMethod: () => void }) {
  return (
    <footer className="mt-20 border-t border-line bg-paper-deep/60">
      <div className="shell grid gap-10 py-12 md:grid-cols-[1.3fr_1fr_1fr]">
        <div>
          <p className="display text-[30px] leading-none">BantayBaha</p>
          <p className="mt-3 max-w-[42ch] text-[13px] leading-relaxed text-ink-soft">
            Hyperlocal flood nowcasting and road-level risk mapping for the MacArthur Highway
            corridor in Barangay Marulas and Barangay Karuhatan, Valenzuela City.
          </p>
          <p className="mt-5 text-[11px] leading-relaxed text-muted">
            Prototype developed for academic evaluation at Our Lady of Fatima University —
            Valenzuela. Hardware accuracy is validated in controlled water-container tests.
          </p>
        </div>
        <div>
          <p className="eyebrow">Data</p>
          <ul className="mt-4 space-y-2.5 text-[12px] leading-relaxed text-ink-soft">
            <li>2 × ESP32 ultrasonic LoRa nodes</li>
            <li>Open-Meteo live hourly rainfall</li>
            <li>Open-Meteo ERA5 archive for storm benchmarking</li>
            <li>Administrator-verified motorist sightings</li>
          </ul>
        </div>
        <div>
          <p className="eyebrow">System</p>
          <ul className="mt-4 space-y-2.5 text-[12px] leading-relaxed text-ink-soft">
            <li>
              <button type="button" onClick={onGoMethod} className="link-underline inline-flex min-h-[44px] items-center">
                Method and thresholds
              </button>
            </li>
            <li>
              <a className="link-underline inline-flex min-h-[44px] items-center" href={`${import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000"}/docs`} target="_blank" rel="noreferrer">
                API reference
              </a>
            </li>
            <li>1-layer Quantile-GRU, 32 hidden units</li>
            <li>Forecast horizons: 15, 30, 45, 60 minutes</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-line">
        <div className="shell flex flex-wrap items-center justify-between gap-2 py-4 text-[10px] uppercase tracking-[0.14em] text-muted">
          <span>BantayBaha · Proposal 08 · Hardware and IoT track</span>
          <span>Readings are not a substitute for local government advisories</span>
        </div>
      </div>
    </footer>
  );
}
