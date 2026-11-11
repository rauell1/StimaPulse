# Solar science and performance checks

## Simple user workflow

1. In **Your power needs**, look up the site location or open **More accurate solar assessment**. Confirm the coordinates, panel slope, and direction. Editing coordinates clears confirmation.
2. Leave **Standard panels** selected for normal installations. Choose panels that collect sunlight on both sides or a carport only when appropriate. Layout settings remain optional details; confirm assumptions with the installer.
3. If no electricity readings are available, use **Estimate use from an equipment list**. Quantities, operating hours, and simultaneous power determine the estimate. Motor starting loads still require an installer check.
4. Save and calculate. A configured solar service saves a full 8,760-hour typical weather snapshot and generation model. A service failure is visible and falls back to the saved seasonal planning basis.
5. Open a completed engineering report and select **Check actual solar readings**. Download the example CSV, replace its sample readings with real data, and upload your file. Keep the original file for reproducibility.
6. The engineering page, client proposal, Word, and PDF include the same saved science and monitoring sections. They retain the issuing organization's existing branding.

## Hosting and configuration

The Python service runs separately from the Next.js Vercel application. It needs Python 3.12, outbound HTTPS to PVGIS at `re.jrc.ec.europa.eu`, and enough CPU and memory for optional historical and Radiance calculations. Install the locked environment:

```sh
cd services/scientific-models
uv sync --locked --all-extras --no-dev
uv run --frozen --all-extras --no-dev uvicorn main:app --host 0.0.0.0 --port 8000
```

Alternatively build the Dockerfile in that directory. Its `.dockerignore` excludes local virtual environments and secrets, and the runtime uses a non-root user. In managed environments with a session CA, supply the combined certificate bundle using the optional BuildKit `proxy_ca` secret; it is never copied into an image layer. Bind deployment secrets through your host's environment settings:

| Setting | Where | Purpose |
| --- | --- | --- |
| `SOLAR_SCIENCE_SERVICE_URL` | Next.js server | HTTPS base URL of the private solar service |
| `DECISION_SERVICE_TOKEN` | Both deployments | Same private bearer token; at least 16 characters, preferably 32 or more random characters |
| `SOLAR_RADIANCE_ANALYSIS=true` | Python service | Enable the bounded illustrative carport ray tracing process |
| `SOLAR_HISTORICAL_ANALYSIS=true` | Python service | Enable the bounded historical loss analysis process |
| `MPLCONFIGDIR=/tmp/matplotlib` | Python service | Writable Matplotlib configuration/cache location |

Never use a `NEXT_PUBLIC` setting for the token. Use HTTPS and restrict service ingress to the application's infrastructure where your host supports it. The two optional analysis switches default off. Installing extras alone does not enable them. Vercel remains the UI/orchestrator; it does not run Radiance or historical Python processes.

The middleware fails closed without a token, bounds request bodies to 8 MB, limits body-reading time and concurrent requests, and rejects unauthenticated requests. Expensive optional work runs in an isolated process group with a 30-second deadline, including child Radiance executables. App calls also have deadlines. Deploy with platform resource limits and a request timeout of at least 45 seconds.

No new migration is needed: optional science and monitoring snapshots use existing run JSON. Recalculate an existing project to obtain the new hourly assessment; old run calculations are preserved. Monitoring adds evidence to a completed run without altering its saved sizing or financial calculation. Its latest snapshot appears in fresh document downloads; the existing immutable completion artifact remains the original calculation record. Each successful monitoring update also writes an audit record.

## Model and units

- PVGIS supplies typical meteorological year horizontal, direct, and diffuse irradiance in W/m², air temperature in degrees Celsius, and wind speed in m/s. Provider samples are normalized to an explicit non-leap UTC reference calendar. Dataset and request fingerprints are saved.
- pvlib computes solar position, transposes irradiance to the actual panel plane, estimates cell temperature with Faiman, and computes DC generation and inverter output with PVWatts. The inverter limit uses the saved AC capacity, not an assumed array-sized inverter.
- Site-local shading and snow assumptions, dirt losses, other losses, temperature effects, conversion losses, and clipping are retained. The saved loss table reconciles potential sunlight to usable AC generation. Negative temperature loss means a cold-weather gain.
- Bifacial installations use pvlib's infinite-sheds model with row spacing, height, ground reflectivity, and rear-side effectiveness. This implements the row-shading capability without requiring the older pvfactors fork as another dependency. It is an idealized row model, not arbitrary surrounding buildings.
- Carport mode additionally runs real bifacial_radiance/Radiance binaries, supplied by the locked pyradiance dependency. It models three idealized rows under one stated illustrative sky. The saved front/rear irradiance and row illustration are **not annual yield, a construction drawing, or a surveyed obstruction model**. The annual bifacial model remains pvlib; ray-trace snapshot results are not silently substituted into annual generation.
- Annual dispatch consumes the saved hourly AC output without repeating panel or inverter losses. Loads, tariffs, outages, and EV windows use the site's local clock. Daylight-saving days do not duplicate EV energy.
- The representative daily illustration uses the selected month's average local-hour solar profile. Financial projections price the year from one repeating day per calendar month (the saved study's monthly average profiles when available), weighted by each month's day count. They are not a bill derived from the full chronological dispatch, so energy totals can differ slightly from the annual result.
- NASA climatology remains modelled horizontal insolation, not measured panel-plane irradiance. Its preview is labelled as a flat-surface planning estimate. Confirmed locations and the hourly service provide the panel-plane transposition for saved authoritative assessments.

## Readings and interpretation

CSV requires `timestamp,solar_kw`; optional columns are `poa_wm2,ambient_temp_c,wind_mps`. Timestamps must contain `Z` or a UTC offset. Readings represent average power over regular 15-, 30-, or 60-minute intervals. Maximum file size is 2 MB and maximum row count is 35,136, allowing up to four years at hourly intervals. Missing solar readings remain missing, rather than becoming zeros.

pvanalytics identifies duplicate timestamps, missing values, stale readings, outliers, and values beyond equipment capacity. Duplicate, missing, stale, and impossible readings are excluded from valid energy; outlier flags require review and do not automatically discard weather variation. Power is integrated over the stated interval.

With matching measured panel-plane irradiance, temperature, and wind, the service computes a weather-matched estimate. Otherwise it uses the completed run's saved typical-year profile and labels that comparison accordingly. A typical-year comparison alone cannot diagnose weather-adjusted underperformance. Ratios use only paired valid readings; actual energy can include additional valid readings without comparison data.

Optional solar-data-tools analysis needs more than one year of readings. Annual degradation requires at least two years. It fits capacity changes and historical loss factors with CLARABEL under a deadline. Unavailable or non-finite estimates remain unavailable. Estimated dirt loss is positive for loss; annual degradation is positive for declining output and negative for improvement. These are diagnostics requiring engineering review, not proof of a specific cause.

Uploads require a signed-in actor with monitoring permission in the run's organization, a same-origin request, shared rate limiting, and a daily quota. Writes recheck tenant ownership and deletion after the external service call. Original CSV contents are not persisted; the saved analysis and audit trail retain its SHA-256 fingerprint.

## Verification

```sh
npm run lint
npm run typecheck
npm test
cd services/scientific-models
uv sync --locked --all-extras
MPLCONFIGDIR=/tmp/matplotlib uv run --frozen --all-extras pytest -q
```

`GET /health` reports service availability. It does not demonstrate PVGIS reachability or a successful analysis. Verify end to end by configuring the service, confirming a known project's coordinates, calculating a fresh run, and checking the saved hourly source, model version, weather fingerprint, and loss table. Then upload real readings and confirm the saved performance section also appears in fresh Word/PDF downloads. A normal installation does not need either optional analysis switch.

CI runs authenticated service boundary tests, real Radiance executables, physics conservation/capacity checks, application tests, and saved-document parity checks. Offline fixtures do not certify live PVGIS access or a production deployment.

## Reviewed sources

| Repository | Adopted contribution |
| --- | --- |
| [pvlib-python](https://github.com/pvlib/pvlib-python) | Hourly solar position, plane-of-array irradiance, temperature, PVWatts and bifacial modelling |
| [pvfactors](https://github.com/rauell1/pvfactors) | Row geometry and rear-side modelling requirements, implemented with pvlib infinite-sheds |
| [bifacial_radiance](https://github.com/NatLabRockies/bifacial_radiance) | Optional actual Radiance carport illustration |
| [pvanalytics](https://github.com/rauell1/pvanalytics) | Readings quality and performance diagnostics |
| [solar-data-tools](https://github.com/NatLabRockies/solar-data-tools) | Optional historical loss, degradation and capacity analysis |
| [AssessingSolar](https://github.com/rauell1/AssessingSolar) | Assessment interpretation and limitations |
| [PV Tutorials](https://github.com/rauell1/pv-tutorials.github.io) | Educational modelling references |
| [Photovoltaic System course](https://github.com/rauell1/2025.2_IT306_Photovoltaic_System) | Equipment-list demand workflow, independently implemented with quantities and correct energy units |

Dependency licenses remain with their packages (including BSD/MIT notices and Radiance's own license). No tutorial assets, notebooks, datasets, or code have been copied wholesale. The course's CC BY material is linked as a reference. Check source licenses before redistributing any future imported assets.
