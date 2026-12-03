# Chapter 1

**Title:** *BantayBaha: Hyperlocal Flood Nowcasting and Road-Level Risk Mapping System for Valenzuela City*

---

## 1.0 Introduction

### 1.1 Background of the Study

Valenzuela City frequently experiences severe localized street flooding along major thoroughfares such as MacArthur Highway due to low ground elevation, drainage bottlenecks, and tidal or riverine backflow along the Tullahan–Meycauayan river system. A recent empirical study by Mamuyac et al. (2025) demonstrated that standing floodwater on Metro Manila roadways sharply degrades traffic mobility, with water depths exceeding 25 centimeters causing lane closures and reducing vehicular flow by 40% to 70% per lane kilometer. Intense urban inundation in the region is repeatedly triggered by multi-scale monsoon and synoptic rainfall systems, as investigated by Llorin and Dairaku (2026) and Bagtasa (2023) during Enhanced Habagat episodes. Along the Tullahan River bordering southern Valenzuela City, Talavera et al. (2024) further documented heavy macroplastic and solid-waste buildup that constricts urban drainage channels. While national weather agencies issue citywide or regional Doppler radar and rainfall advisories, macro-level alerts lack street-level depth resolution—leaving motorists and commuters unaware of actual road water depths until vehicles are stranded and traffic corridors are paralyzed.

Recent studies show that combining localized Internet of Things (IoT) water-level sensing, open meteorological data, and crowdsourced motorist reports can close this street-level visibility gap. In Quezon City, Crucillo et al. (2026) demonstrated an IoT-based Flood Early Warning System using ESP32 microcontrollers, ultrasonic water-level sensors, LoRa wireless communication, and solar power validated under controlled water-level tests, though its forecasting relied only on simple one-hour linear regression. Similarly, DOST-ASTI (2018) reported on street-level flood sensors in Metro Manila paired with machine learning, while Esparza et al. (2024) and Songchon et al. (2021) confirmed that verified crowdsourced citizen reports effectively supplement physical flood gauges across urban road networks. However, relying on raw sensor readings alone only tells motorists whether a road is *already* flooded rather than whether it will become impassable over the next hour.

To provide advance warning without heavy server requirements, lightweight deep recurrent neural networks have emerged as practical short-term flood nowcasters. Cho et al. (2022) highlighted that Gated Recurrent Unit (GRU) networks streamline recurrent memory gating into two gates, reducing parameters and training time compared to Long Short-Term Memory (LSTM) models while maintaining strong water-level prediction accuracy. Furthermore, pairing recurrent networks with quantile regression (Koenker & Bassett, 1978; Pasche & Engelke, 2024) enables models to estimate continuous flood depth alongside lower and upper uncertainty bounds rather than single point guesses.

Addressing the lack of hyperlocal road-depth visibility and short-term passability forecasts in Valenzuela City, this study develops **BantayBaha: Hyperlocal Flood Nowcasting and Road-Level Risk Mapping System for Valenzuela City**. By fusing ultrasonic LoRa water-level edge nodes, open meteorological API rainfall data, a lightweight Quantile-GRU 15-to-60-minute nowcasting model, and crowdsourced motorist passability confirmations within a live Leaflet Web GIS portal, BantayBaha equips Valenzuela City commuters, motorists, and disaster risk reduction personnel with actionable street-level flood intelligence.

---

### 1.2 Statement of the Problem

Macro-level weather and rainfall advisories in Metro Manila do not provide street-level water depth measurements or short-term road passability forecasts along critical Valenzuela City thoroughfares such as MacArthur Highway. Consequently, motorists, commuters, and local responders lack timely information on whether flood choke points are passable to light vehicles, restricted to high-clearance trucks, or completely submerged. Thus, this study aims to design, develop, and evaluate **BantayBaha: Hyperlocal Flood Nowcasting and Road-Level Risk Mapping System for Valenzuela City**.

Specifically, this study seeks to answer the following questions:

1. How can solar-powered ESP32 ultrasonic water-level LoRa edge nodes be developed to measure and transmit localized water-depth readings from selected flood choke points?;
2. How can a lightweight Quantile-GRU spatio-temporal nowcasting model fuse water-level readings and open meteorological API data to forecast road water accumulation 15, 30, 45, and 60 minutes in advance?;
3. How can a live Leaflet Web GIS mapping portal visualize real-time and forecasted water depths alongside street passability statuses (*Passable to Light Vehicles*, *Trucks Only*, and *Submerged*)?;
4. How can crowdsourced motorist passability confirmations be integrated and verified on the web portal to supplement sensor telemetry?; and
5. How does the proposed system perform in terms of forecasting accuracy (Mean Absolute Error [MAE], Root Mean Square Error [RMSE], and alert lead-time accuracy) and software quality compliance under the ISO/IEC 25010:2023 standard?

---

### 1.3 Objectives of the Study

#### 1.3.1 General Objective

To build a hyperlocal flood nowcasting and road-level risk mapping system for Valenzuela City fusing IoT edge sensors, open meteorological weather data, and crowdsourced motorist reports.

#### 1.3.2 Specific Objectives

1. To develop 2 solar-powered ESP32 ultrasonic water-level LoRa prototype nodes representing critical flood choke points in Valenzuela City;
2. To train a lightweight Quantile-GRU nowcasting model forecasting road water accumulation 15, 30, 45, and 60 minutes in advance using water-level series and open meteorological API rainfall data;
3. To build a live Leaflet Web GIS mapping portal displaying real-time water levels, 15-to-60-minute forecasts, and street passability indicators (*Passable to Light Vehicles*, *Trucks Only*, and *Submerged*);
4. To integrate a crowdsourced motorist passability confirmation module with administrator verification to validate on-road conditions; and
5. To evaluate the system’s forecasting performance (MAE, RMSE, and alert lead-time accuracy) and software quality compliance using the ISO/IEC 25010:2023 standard.

---

### 1.4 Scope and Limitation

**Scope.** BantayBaha focuses on hyperlocal road-level flood monitoring, 15-to-60-minute depth nowcasting, and passability risk mapping for **two representative critical flood choke points along the MacArthur Highway corridor in Valenzuela City** (specifically Barangay Marulas and Barangay Karuhatan). On the hardware side, the study develops **two solar-backed ESP32 ultrasonic LoRa edge sensor nodes** paired with a receiver gateway that forwards centimeter-level water depth readings to the backend server. On the software and AI side, the system ingests localized precipitation data from the **Open-Meteo Weather API**, runs a lightweight **PyTorch Quantile-GRU** network (predicting 10th, 50th, and 90th percentile depths at 15, 30, 45, and 60 minutes ahead, compared against a Persistence baseline), and displays street passability categories—**Passable to Light Vehicles** ($< 15\text{ cm}$), **Trucks Only / Caution** ($15\text{–}40\text{ cm}$), and **Submerged / Impassable** ($> 40\text{ cm}$)—aligned with MMDA flood gauge thresholds on a **React and Leaflet Web GIS** interface. Registered motorists can submit passability confirmations, which an Administrator/CDRRMO user can verify for map display.

**Limitations.** Due to seasonal dry spells, El Niño rainfall variability (PAGASA, 2026), the absence of guaranteed heavy rain events during the academic testing period, and local government permitting requirements for mounting permanent poles along national highways, **physical ultrasonic sensor accuracy and LoRa packet transmission will be validated under controlled water-container flood simulations** rather than permanent unattended street installation. Correspondingly, **historical storm rainfall datasets for Valenzuela City retrieved from the Open-Meteo ERA5 archive** paired with documented drainage accumulation series will be used to train and benchmark the Quantile-GRU model across realistic typhoon scenarios. The platform is accessible via standard desktop and mobile web browsers and excludes native iOS/Android apps, automated turn-by-turn vehicle rerouting, SMS cell-broadcasting, and official emergency dispatch certification.

---

### 1.5 Significance of the Study

* **Motorists, Commuters, and Residents of Valenzuela City.** The web portal gives travelers clear, street-level passability indicators (*Passable to Light Vehicles*, *Trucks Only*, *Submerged*) and 15-to-60-minute water-depth forecasts before entering flood-prone stretches such as MacArthur Highway, reducing vehicle stalling and travel delays.
* **Valenzuela City Disaster Risk Reduction and Management Office (VCDRRMO).** BantayBaha serves as a low-cost hyperlocal decision-support prototype combining LoRa ultrasonic telemetry, short-term AI flood forecasts, and verified motorist reports to supplement existing citywide monitoring and CCTV observation.
* **Future Researchers.** This study provides a practical reference implementation demonstrating how low-cost ESP32 LoRa ultrasonic edge nodes, open meteorological APIs, and lightweight Quantile-GRU networks can be integrated and evaluated for urban street-level flood nowcasting.

---

## References

Bagtasa, G. (2023). Characterization of the 2012 and 2013 Metro Manila “Enhanced Habagat” heavy rainfall events. *Philippine Journal of Science*, *152*(S1), 123–135. https://doi.org/10.56899/152.s1.10

Cho, M., Kim, C., Jung, K., & Jung, H. (2022). Water level prediction model applying a Long Short-Term Memory (LSTM)–Gated Recurrent Unit (GRU) method for flood prediction. *Water*, *14*(14), Article 2221. https://doi.org/10.3390/w14142221

Crucillo, E. E., Lucero, H. R., Gelito, M. A. N., Medina, L. M. C., & Palconit, J. R. O. (2026). FEWS: IoT-based flood early warning system for Barangay Doña Imelda, Quezon City. *International Journal of Research and Innovation in Applied Science*, *11*(1), 1233–1243. https://doi.org/10.51584/IJRIAS.2026.110100105

Department of Science and Technology–Advanced Science and Technology Institute. (2018, December 5). *2016 paper on “A real time urban flood monitoring system for Metro Manila”*. https://asti.dost.gov.ph/communications/journals-and-scientific-papers/a-real-time-urban-flood-monitoring-system-for-metro-manila/

Esparza, M., Farahmand, H., Liu, X., & Mostafavi, A. (2024). Enhancing inundation monitoring of road networks using crowdsourced flood reports. *Urban Informatics*, *3*(1), Article 25. https://doi.org/10.1007/s44212-024-00055-7

International Organization for Standardization & International Electrotechnical Commission. (2023). *Systems and software engineering — Systems and software Quality Requirements and Evaluation (SQuaRE) — Product quality model* (ISO/IEC Standard No. 25010:2023). https://www.iso.org/standard/78176.html

Koenker, R., & Bassett, G., Jr. (1978). Regression quantiles. *Econometrica*, *46*(1), 33–50. https://doi.org/10.2307/1913643

Llorin, A. G. A., & Dairaku, K. (2026). A multi-scale investigation of rainfall drivers over Metro Manila, Philippines using empirical orthogonal function analysis. *Urban Climate*, *65*, Article 102756. https://doi.org/10.1016/j.uclim.2025.102756

Mamuyac, L. K., Delos Reyes, J. R., Lumanglas, L. S., Rebotiaco, E. L., Fukuda, A., & Fillone, A. M. (2025). Flood-induced effects on vehicular traffic in Metro Manila, Philippines. *Natural Hazards*, *121*(12), 14907–14933. https://doi.org/10.1007/s11069-025-07382-1

Open-Meteo. (n.d.). *Weather forecast and historical weather API*. https://open-meteo.com/en/docs

Pasche, O. C., & Engelke, S. (2024). Neural networks for extreme quantile regression with an application to forecasting of flood risk. *The Annals of Applied Statistics*, *18*(4), 2818–2839. https://doi.org/10.1214/24-aoas1907

Philippine Atmospheric, Geophysical and Astronomical Services Administration. (2026, November 3). *El Niño advisory no. 6* [ENSO advisory]. https://pubfiles.pagasa.dost.gov.ph/pagasaweb/files/climate/elninolanina/ENSO_Advisory6_OS.pdf

Songchon, C., Wright, G., & Beevers, L. (2021). Quality assessment of crowdsourced social media data for urban flood management. *Computers, Environment and Urban Systems*, *90*, Article 101690. https://doi.org/10.1016/j.compenvurbsys.2021.101690

Talavera, A. L., Dalida, L. F. M., & Diola, M. B. L. D. (2024). Riverine macroplastic survey along the segments of Tullahan River in Metro Manila, Philippines. *Frontiers in Environmental Science*, *12*, Article 1396525. https://doi.org/10.3389/fenvs.2024.1396525
