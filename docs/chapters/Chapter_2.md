# Chapter 2

## 2.0 Review of Related Literature and Studies

The review of related literature and studies establishes the empirical and technical foundation for *BantayBaha: Hyperlocal Flood Nowcasting and Road-Level Risk Mapping System for Valenzuela City*. It examines the causes and commuter impacts of street-level flooding in Valenzuela City and Metro Manila, the role of low-cost solar-powered ultrasonic and LoRa IoT edge nodes for localized water-depth measurement, the integration of open meteorological APIs and historical rainfall archives, lightweight Gated Recurrent Unit (GRU) neural networks with quantile regression for 15-to-60-minute flood nowcasting, Leaflet Web GIS portals for vehicle passability visualization, crowdsourced motorist confirmations, and software evaluation under ISO/IEC 25010:2023. Across prior works, a clear gap remains: regional weather advisories and static hazard maps lack street-level depth resolution, while existing local IoT prototypes rely on simple linear projection without probabilistic recurrent nowcasting or crowdsourced motorist verification.

Synthesizing these findings supports BantayBaha’s integrated Urban IoT and hydro-informatics architecture—fusing two solar-backed ESP32 ultrasonic LoRa edge nodes, Open-Meteo precipitation data, a lightweight Quantile-GRU 15-to-60-minute nowcaster, and verified motorist passability confirmations inside a browser-accessible Leaflet Web GIS platform for Valenzuela City.

---

### 2.1 Related Literatures

#### 2.1.1 Local Literatures

Philippine disaster risk reduction policy mandates localized early warning and accessible hazard communication. Under Republic Act No. 10121, the Philippine Disaster Risk Reduction and Management (DRRM) Act of 2010, national agencies and local government units (LGUs) are directed to establish community-based early warning systems and localized risk monitoring to reduce disaster impacts (Republic Act No. 10121, 2010). Operational situation reports confirm that Valenzuela City actively maintains an Emergency Operations Center (EOC), monitors pumping stations and floodgates, and coordinates road passability monitoring along major corridors during severe tropical cyclones (National Disaster Risk Reduction and Management Council [NDRRMC], 2024).

Despite active citywide monitoring, macro-level weather bulletins and static screening maps cannot tell motorists whether a specific stretch of road is currently passable. The Philippine Atmospheric, Geophysical and Astronomical Services Administration (PAGASA, n.d.) emphasizes that operational flood forecasting requires combining rainfall data with localized water-level measurements rather than relying on rainfall totals alone. Similarly, GeoRisk Philippines (n.d.), through HazardHunterPH, notes that static flood hazard maps are intended for broad planning rather than real-time street passability. To standardize motorist guidance, the Metropolitan Manila Development Authority (MMDA) classifies street flood depths from gutter-deep (~20 cm, passable to all vehicles) to half-tire (~33 cm) and knee-deep (~48 cm, not passable to light vehicles), up to tire-deep (~66 cm, impassable to all vehicles). BantayBaha aligns its street passability categories—*Passable to Light Vehicles* ($< 15\text{ cm}$), *Trucks Only / Caution* ($15\text{–}40\text{ cm}$), and *Submerged / Not Passable* ($> 40\text{ cm}$)—directly with operational MMDA flood depth thresholds.

Meteorological and environmental literature further explains why Valenzuela City thoroughfares such as MacArthur Highway suffer rapid localized flooding. Bagtasa (2023) characterized the 2012 and 2013 Metro Manila Enhanced Habagat episodes, showing how tropical cyclones enhance monsoon flow to produce prolonged, high-intensity urban rain. Llorin and Dairaku (2026) likewise confirmed that overlapping synoptic and mesoscale systems repeatedly drive extreme precipitation across Metro Manila. Compounding rainfall intensity, Talavera et al. (2024) documented substantial macroplastic and solid-waste accumulation along the Tullahan River in Quezon City and Valenzuela City, worsening localized drainage choke points. Meanwhile, Mercado et al. (2020) noted permitting and maintenance constraints for permanent public-road infrastructure, and PAGASA (2026) highlighted El Niño rainfall variability—factors that justify validating IoT sensor hardware under controlled water-container conditions while supplementing model training with archived historical storm rainfall when live heavy rain is absent.

#### 2.1.2 Foreign Literatures

International hydro-informatics literature grounds BantayBaha’s meteorological data pipeline, deep learning model, Web GIS mapping, and software evaluation standards. Hersbach et al. (2020) introduced the ECMWF ERA5 global reanalysis providing hourly historical precipitation records, which programmatic services such as Open-Meteo (n.d.) expose alongside live weather forecasts via open REST APIs without complex licensing barriers. When generating continuous training sequences across archived storms, conceptual urban runoff relationships documented in the U.S. EPA Storm Water Management Model (SWMM) manual explain how rainfall inflow and drainage outflow govern street water accumulation and recession (Rossman & Huber, 2016).

For short-term sequence forecasting, Bentivoglio et al. (2022) reviewed deep learning models for flood forecasting, confirming that recurrent neural networks deliver fast real-time inference suitable for hyperlocal nowcasting when paired with uncertainty estimation. K. Cho et al. (2014) introduced the Gated Recurrent Unit (GRU), simplifying recurrent gating into update and reset gates so sequential dependencies can be learned with fewer parameters than LSTM architectures. Combining neural networks with quantile regression via Pinball Loss (Koenker & Bassett, 1978) produces lower, median, and upper flood-depth bounds, while Hyndman and Athanasopoulos (2021) established standard benchmarking against naive persistence baselines using MAE and RMSE.

In civic Web GIS and crowdsourcing, Holderness and Turpin (2015) showed through PetaJakarta that geolocated citizen flood reports substantially improve street-level situational awareness when structured and verified, while da Silva et al. (2023) demonstrated through the RiverCure Portal how modular Web GIS architectures pair backend flood services with lightweight browser maps. Finally, ISO/IEC 25010:2023 under the SQuaRE series defines standard software product quality characteristics—including functional suitability, performance efficiency, interaction capability, reliability, and security—providing an objective evaluation framework for web-based IoT decision-support systems (ISO/IEC, 2023).

---

### 2.2 Related Studies

#### 2.2.1 Local Studies

Local empirical studies confirm both the severe traffic impact of street flooding and the feasibility of combining IoT sensors, machine learning, and Web GIS in Metro Manila and Valenzuela City. Mamuyac et al. (2025) analyzed vehicular traffic across flooded Metro Manila roads and found that water depths above 25 cm trigger lane closures and cut traffic flow by 40% to 70% per lane kilometer, underscoring the practical value of centimeter-level passability alerts along busy arteries such as MacArthur Highway. At the national portal scale, Lagmay et al. (2017) demonstrated through Project NOAH that browser-based Web GIS maps greatly improve public access to hazard data, though return-period hazard layers do not track dynamic 15-to-60-minute street passability at specific choke points.

Several Philippine studies directly inform BantayBaha’s IoT and local modeling design:

* **DOST-ASTI (2018)** reported on a Metro Manila urban flood monitoring deployment that installed street-level water-depth and rain sensors transmitting telemetry to web interfaces and applying Random Forest prediction, confirming the viability of pairing localized street sensors with machine learning.
* **Dela Cruz (2025)** developed a web-based weather and geoinformatics platform specifically for **Valenzuela City** using multiple linear regression for three-day rainfall probability alongside manual/CCTV road updates. BantayBaha builds upon this Valenzuela City foundation by targeting hyperlocal 15-to-60-minute centimeter-level road depth nowcasting fused with ultrasonic LoRa edge nodes.
* **Crucillo et al. (2026)** built an **IoT-based Flood Early Warning System (FEWS)** in Quezon City integrating **ESP32 microcontrollers, ultrasonic water-level sensors, LoRa communication, and solar power**, and validated hardware operation using a **controlled movable-floater water test** alongside a one-hour linear regression projection. Their work directly validates BantayBaha’s ESP32 + ultrasonic + LoRa + solar hardware stack and controlled container testing methodology, while BantayBaha advances the forecasting core from simple linear regression to a probabilistic Quantile-GRU network with crowdsourced motorist confirmations.
* **Panfilova et al. (2024)** applied deep neural networks to urban flood susceptibility in Metro Manila, confirming the suitability of deep learning for Metro Manila flood patterns while leaving an opening for dynamic 15-to-60-minute sequence nowcasting.

#### 2.2.2 Foreign Studies

Foreign empirical studies validate BantayBaha’s combination of rainfall-driven flood series, GRU networks, quantile uncertainty, and crowdsourced road confirmations:

* **Chen et al. (2024)** and **Chen and Wang (2026)** demonstrated that while rainfall spatial resolution influences urban flood modeling, pairing hydrological runoff series with deep learning enables rapid, accurate urban flood depth prediction across historical storm events—supporting BantayBaha’s use of archived Open-Meteo storm series to train its nowcaster alongside sensor telemetry.
* **M. Cho et al. (2022)** compared LSTM and GRU water-level prediction models, confirming that GRU cells reduce parameter complexity and training cost while achieving competitive flood-forecasting accuracy suitable for lightweight deployment.
* **Pasche and Engelke (2024)** combined recurrent neural networks with quantile regression to forecast flood risk distributions, demonstrating that quantile RNNs reliably capture peak flood uncertainty and support lead-time threshold alerts.
* **Esparza et al. (2024)** and **Songchon et al. (2021)** proved that crowdsourced municipal and citizen flood reports—when filtered for spatiotemporal validity—accurately reflect road-network inundation and complement sparse physical sensor nodes, directly supporting BantayBaha’s verified motorist passability confirmation feature.

---

## References

Bagtasa, G. (2023). Characterization of the 2012 and 2013 Metro Manila “Enhanced Habagat” heavy rainfall events. *Philippine Journal of Science*, *152*(S1), 123–135. https://doi.org/10.56899/152.s1.10

Bentivoglio, R., Isufi, E., Jonkman, S. N., & Taormina, R. (2022). Deep learning methods for flood mapping: A review of existing applications and future research directions. *Hydrology and Earth System Sciences*, *26*(16), 4345–4378. https://doi.org/10.5194/hess-26-4345-2022

Chen, G., Hou, J., Liu, Y., Li, X., Qiao, X., & Li, D. (2024). Study on the sensitivity of urban inundation and watershed flood simulation to rainfall data spatial resolution. *Urban Climate*, *57*, Article 102125. https://doi.org/10.1016/j.uclim.2024.102125

Chen, H., & Wang, J. (2026). Rapid urban flood simulation and prediction using integrated hydrodynamic modeling and deep learning approaches. *Water Resources Management*, *40*(2), Article 67. https://doi.org/10.1007/s11269-025-04400-6

Cho, K., van Merriënboer, B., Gulcehre, C., Bahdanau, D., Bougares, F., Schwenk, H., & Bengio, Y. (2014). Learning phrase representations using RNN encoder–decoder for statistical machine translation. In *Proceedings of the 2014 Conference on Empirical Methods in Natural Language Processing (EMNLP)* (pp. 1724–1734). Association for Computational Linguistics. https://doi.org/10.3115/v1/D14-1179

Cho, M., Kim, C., Jung, K., & Jung, H. (2022). Water level prediction model applying a Long Short-Term Memory (LSTM)–Gated Recurrent Unit (GRU) method for flood prediction. *Water*, *14*(14), Article 2221. https://doi.org/10.3390/w14142221

Crucillo, E. E., Lucero, H. R., Gelito, M. A. N., Medina, L. M. C., & Palconit, J. R. O. (2026). FEWS: IoT-based flood early warning system for Barangay Doña Imelda, Quezon City. *International Journal of Research and Innovation in Applied Science*, *11*(1), 1233–1243. https://doi.org/10.51584/IJRIAS.2026.110100105

da Silva, A. R., Estima, J., Marques, J., Gamito, I., Serra, A., Moura, L., Ricardo, A. M., Mendes, L., & Ferreira, R. (2023). A Web GIS platform to model, simulate and analyze flood events: The RiverCure Portal. *ISPRS International Journal of Geo-Information*, *12*(7), Article 268. https://doi.org/10.3390/ijgi12070268

Dela Cruz, E. B. M. (2025). A web based weather & geoinformatics system using multiple linear regression: Data analytics approach. *Horizon Journal of Humanities and Social Sciences Research*, *7*(S), 69–86. https://doi.org/10.37534/bp.jhssr.2025.v7.nS.id1295.p69-86

Department of Science and Technology–Advanced Science and Technology Institute. (2018, December 5). *2016 paper on “A real time urban flood monitoring system for Metro Manila”*. https://asti.dost.gov.ph/communications/journals-and-scientific-papers/a-real-time-urban-flood-monitoring-system-for-metro-manila/

Esparza, M., Farahmand, H., Liu, X., & Mostafavi, A. (2024). Enhancing inundation monitoring of road networks using crowdsourced flood reports. *Urban Informatics*, *3*(1), Article 25. https://doi.org/10.1007/s44212-024-00055-7

GeoRisk Philippines. (n.d.). *HazardHunterPH* [Web application]. Department of Science and Technology–Philippine Institute of Volcanology and Seismology. https://hazardhunter.georisk.gov.ph/map

Hersbach, H., Bell, B., Berrisford, P., Hirahara, S., Horányi, A., Muñoz-Sabater, J., Nicolas, J., Peubey, C., Radu, R., Schepers, D., Simmons, A., Soci, C., Abdalla, S., Abellan, X., Balsamo, G., Bechtold, P., Biavati, G., Bidlot, J., Bonavita, M., ... Thépaut, J.-N. (2020). The ERA5 global reanalysis. *Quarterly Journal of the Royal Meteorological Society*, *146*(730), 1999–2049. https://doi.org/10.1002/qj.3803

Holderness, T., & Turpin, E. (2015). From social media to GeoSocial intelligence: Crowdsourcing civic co-management for flood response in Jakarta, Indonesia. In S. Nepal, C. Paris, & D. Georgakopoulos (Eds.), *Social media for government services* (pp. 115–133). Springer. https://doi.org/10.1007/978-3-319-27237-5_6

Hyndman, R. J., & Athanasopoulos, G. (2021). *Forecasting: Principles and practice* (3rd ed.). OTexts. https://otexts.com/fpp3/

International Organization for Standardization & International Electrotechnical Commission. (2023). *Systems and software engineering — Systems and software Quality Requirements and Evaluation (SQuaRE) — Product quality model* (ISO/IEC Standard No. 25010:2023). https://www.iso.org/standard/78176.html

Koenker, R., & Bassett, G., Jr. (1978). Regression quantiles. *Econometrica*, *46*(1), 33–50. https://doi.org/10.2307/1913643

Lagmay, A. M. F. A., Racoma, B. A., Aracan, K. A., Alconis-Ayco, J., & Saddi, I. L. (2017). Disseminating near-real-time hazards information and flood maps in the Philippines through Web-GIS. *Journal of Environmental Sciences*, *59*, 13–23. https://doi.org/10.1016/j.jes.2017.03.014

Llorin, A. G. A., & Dairaku, K. (2026). A multi-scale investigation of rainfall drivers over Metro Manila, Philippines using empirical orthogonal function analysis. *Urban Climate*, *65*, Article 102756. https://doi.org/10.1016/j.uclim.2025.102756

Mamuyac, L. K., Delos Reyes, J. R., Lumanglas, L. S., Rebotiaco, E. L., Fukuda, A., & Fillone, A. M. (2025). Flood-induced effects on vehicular traffic in Metro Manila, Philippines. *Natural Hazards*, *121*(12), 14907–14933. https://doi.org/10.1007/s11069-025-07382-1

Mercado, J. M. R., Kawamura, A., & Amaguchi, H. (2020). Interrelationships of the barriers to integrated flood risk management adaptation in Metro Manila, Philippines. *International Journal of Disaster Risk Reduction*, *49*, Article 101683. https://doi.org/10.1016/j.ijdrr.2020.101683

National Disaster Risk Reduction and Management Council. (2024, November 5). *SitRep No. 29 for combined effects of TCs Kristine and Leon (2024)* [Situation report]. https://adinet.ahacentre.org/assets/uploads/supported_doc/20241105-SitRep_No._29_for_Combined_Effects_of_TCs_KRISTINE_and_LEON_2024.pdf

Open-Meteo. (n.d.). *Weather forecast and historical weather API*. https://open-meteo.com/en/docs

Panfilova, T., Kukartsev, V., Tynchenko, V., Tynchenko, Y., Kukartseva, O., Kleshko, I., Wu, X., & Malashin, I. (2024). Flood susceptibility assessment in urban areas via deep neural network approach. *Sustainability*, *16*(17), Article 7489. https://doi.org/10.3390/su16177489

Pasche, O. C., & Engelke, S. (2024). Neural networks for extreme quantile regression with an application to forecasting of flood risk. *The Annals of Applied Statistics*, *18*(4), 2818–2839. https://doi.org/10.1214/24-aoas1907

Philippine Atmospheric, Geophysical and Astronomical Services Administration. (n.d.). *Floods*. https://bagong.pagasa.dost.gov.ph/learning-tools/floods

Philippine Atmospheric, Geophysical and Astronomical Services Administration. (2026, November 3). *El Niño advisory no. 6* [ENSO advisory]. https://pubfiles.pagasa.dost.gov.ph/pagasaweb/files/climate/elninolanina/ENSO_Advisory6_OS.pdf

Republic Act No. 10121. (2010). *Philippine Disaster Risk Reduction and Management Act of 2010*. Official Gazette of the Republic of the Philippines. https://www.officialgazette.gov.ph/2010/05/27/republic-act-no-10121/

Rossman, L. A., & Huber, W. C. (2016). *Storm Water Management Model reference manual: Volume I—Hydrology (revised)* (EPA/600/R-15/162A). U.S. Environmental Protection Agency. https://nepis.epa.gov/Exe/ZyPDF.cgi?Dockey=P100NYRA.PDF

Songchon, C., Wright, G., & Beevers, L. (2021). Quality assessment of crowdsourced social media data for urban flood management. *Computers, Environment and Urban Systems*, *90*, Article 101690. https://doi.org/10.1016/j.compenvurbsys.2021.101690

Talavera, A. L., Dalida, L. F. M., & Diola, M. B. L. D. (2024). Riverine macroplastic survey along the segments of Tullahan River in Metro Manila, Philippines. *Frontiers in Environmental Science*, *12*, Article 1396525. https://doi.org/10.3389/fenvs.2024.1396525
