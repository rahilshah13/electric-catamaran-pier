export const UNIT_MAP = {
  Rpm: 'RPM',
  MmMin: 'mm/min',
  GCm3: 'g/cm³',
  Mm: 'mm',
  MPas: 'mPa·s',
  KgM3: 'kg/m³',
  Gsm: 'g/m²',
  Mbar: 'mbar',
  Mbar15Min: 'mbar/15m',
  C: '°C',
  Celsius: '°C',
  Hours: 'hr',
  Kg: 'kg',
  Mhz: 'MHz',
  Nm: 'N·m',
  N: 'N',
  Mpa: 'MPa',
  Cfm: 'CFM',
  V: 'V',
  Pct: '%',
  Kwh: 'kWh',
  Kohm: 'kΩ',
  Ms: 'ms',
  Kw: 'kW',
  Bar: 'bar',
  Sec: 's',
  Vdc: 'VDC',
  Ma: 'mA',
  Knots: 'kn',
  Ft: 'ft',
  Years: 'yr',
  NtuDelta: 'NTU Δ',
  M: 'm',
  Khz: 'kHz',
  Tons: 'tons',
  Inches: 'in',
  Psi: 'psi',
  Mph: 'mph',
  Deg: '°',
  Mohm: 'MΩ'
};

export const INITIAL_CATAMARAN_BRANCHES = [
  {
    id: 'cat-01',
    branch: 'Site Tooling & Master Plug CNC',
    category: 'Tooling',
    type: 'STEP',
    name: '01_Site_Tooling_And_Master_Plug_CNC.step',
    standardRef: 'ISO 10303-21 AP242 / ISO 2768-m',
    acceptanceCriteria: 'Datum tolerance <= +/- 0.15 mm; surface roughness Ra <= 0.8 um; plug Tg > 90 C',
    verificationRecord: 'Laser tracker deviation point-cloud report & surface profilometer log',
    content: 'ISO 10303-21 AP242 - 5-Axis CNC Machining protocol for 14.5m Port/Starboard Hull Master Plugs. Spindle speed: 18,000 RPM, feed rate: 12,000 mm/min using high-temp epoxy tooling board (density 0.75 g/cm3, Tg > 90C). Surface finish target: Ra <= 0.8 um with compatible epoxy surface coat and PTFE semi-permanent mold sealer.',
    status: 'Pending',
    parameters: {
      spindleSpeedRpm: '18000',
      feedRateMmMin: '12000',
      epoxyToolingDensityGCm3: '0.75',
      maxDatumToleranceMm: '0.15',
      surfaceFinishTarget: 'Ra 0.8 um'
    },
    tasks: [
      'Mount high-temperature epoxy tooling board blocks (0.75 g/cm3) to precision steel master bed using vacuum chucks and mechanical anchor toggles.',
      'Execute roughing toolpath using 25mm ball-nose carbide cutter with 55% stepover and constant chip load calculation.',
      'Execute finishing 5-axis simultaneous toolpath with 2mm ball-nose cutter, eliminating chatter marks across complex tumblehome curvatures.',
      'Perform dimensional laser tracker verification against CAD datum lines, confirming hull loft tolerances within +/- 0.15 mm.',
      'Apply three coats of compatible high-temp epoxy tooling sealer, wet-sand through 800-grit abrasive, and buff with styrene-free semi-permanent release agent.'
    ]
  },
  {
    id: 'cat-02',
    branch: 'Raw Materials & Sourcing',
    category: 'Materials',
    type: 'JSON',
    name: '02_Resin_And_Core_Material_Manifest.json',
    standardRef: 'ISO 12215-5 / DNV-RU-HSLC Pt.2 Ch.2',
    acceptanceCriteria: 'Resin viscosity < 350 mPa*s at 25 C; mix ratio tolerance +/- 1.5%; core moisture < 0.5%',
    verificationRecord: 'Batch Certificate of Analysis (CoA), FTIR sizing spectrum, load-cell batch ticket',
    content: JSON.stringify({
      resin: 'Bio-Epoxy SR GreenPoxy 56 (56% bio-based carbon content, EN 16640)',
      hardener: 'SD 4771 low-viscosity infusion amine hardener (280 mPa*s at 25C)',
      core: 'Structural Closed-Cell PET Foam HT70 25mm (density 70 kg/m3, ISO 845)',
      reinforcement: 'Quadraxial Carbon Fiber Fabric 600 g/m2 [0/+45/-45/90] epoxy-sized'
    }, null, 2),
    status: 'Pending',
    parameters: {
      resinSystem: 'SR GreenPoxy 56 / SD 4771',
      maxViscosityMPas: '350',
      coreDensityKgM3: '70',
      reinforcementGsm: '600'
    },
    tasks: [
      'Inspect bio-epoxy resin and infusion hardener drums upon delivery; log batch numbers, Certificate of Analysis (CoA), and viscosity curves.',
      'Execute Fourier-transform infrared spectroscopy (FTIR) sample checks on multiaxial carbon fabric to confirm epoxy-compatible fiber sizing.',
      'Condition closed-cell PET foam panels in climate-controlled staging bay at 20C and < 50% relative humidity to prevent moisture entrapment.',
      'Meter resin-to-hardener mass ratios via calibrated digital load cells within +/- 1.5% stoichiometric tolerance.',
      'Stage VARTM consumables including high-temp tacky tape, peel ply, MTI microporous vent membrane, and spiral infusion tubing.'
    ]
  },
  {
    id: 'cat-03',
    branch: 'Infusion & Lamination',
    category: 'Fabrication',
    type: 'CSV',
    name: '03_Vacuum_Assisted_Infusion_Telemetry.csv',
    standardRef: 'ISO 12215-5 / DNV-RU-HSLC Pt.3 Ch.4',
    acceptanceCriteria: 'Absolute vacuum <= 3.0 mbar; leak rate <= 3.0 mbar/15 min; Vf >= 55%; post-cure Tg >= 75 C',
    verificationRecord: 'Vacuum decay log, infrared resin-front log, DSC Tg & burn-off coupon report',
    content: 'timestamp,vacuum_mbar,leak_rate_mbar_15m,resin_temp_c,resin_flow_rate_lpm\n2026-10-11T08:00:00Z,2.2,1.4,26.1,1.2\n2026-10-11T08:30:00Z,2.1,1.4,26.5,1.5\n2026-10-11T09:00:00Z,1.9,1.2,27.0,1.8\n2026-10-11T10:15:00Z,1.8,1.1,27.4,0.9',
    status: 'Pending',
    parameters: {
      targetVacuumMbar: '2.0',
      maxLeakRateMbar15Min: '3.0',
      injectionTempC: '26',
      postCureTempC: '65',
      postCureHours: '12'
    },
    tasks: [
      'Lay up multiaxial carbon plies inside female mold cavity per ISO 12215-5 laminate schedule using laser-projected ply orientation guides.',
      'Install spiral feed runners, sequential resin injection ports, and MTI breathable vacuum perimeter galleries with double-sealed tacky tape.',
      'Pull full vacuum (< 3.0 mbar absolute) and execute 15-minute drop test; reject bag if pressure rise exceeds 3.0 mbar.',
      'Initiate VARTM bio-epoxy infusion at 26C controlled resin temperature (< 350 mPa*s viscosity), tracking wet-out across keel and chine zones.',
      'Clamp feed lines at complete wet-out, maintain vacuum through gelation, and run ramped 12-hour post-cure at 65C to achieve Tg >= 75C.'
    ]
  },
  {
    id: 'cat-04',
    branch: 'Demolding & Ultrasonic NDT',
    category: 'Quality Assurance',
    type: 'JSON',
    name: '04_Hull_Demolding_And_Phased_Array_UT.json',
    standardRef: 'ISO 12215-5 / ASTM E2580 (Ultrasonic Composite NDT)',
    acceptanceCriteria: 'Zero delamination > 6 mm diameter; laminate thickness within -2% / +8% of schedule; Barcol >= 42',
    verificationRecord: 'Phased-array ultrasonic C-scan map, Barcol hardness log, demolded hull weight certificate',
    content: JSON.stringify({
      ndt_method: 'Phased-Array Ultrasonic Testing (PAUT) 5 MHz composite probe',
      min_skin_thickness_mm: 4.8,
      glass_transition_tg_c: 78.4,
      demolded_hull_mass_kg: 1140
    }, null, 2),
    status: 'Pending',
    parameters: {
      pautProbeFreqMhz: '5.0',
      minTgCelsius: '75',
      maxVoidDefectMm: '6.0',
      targetHullMassKg: '1140'
    },
    tasks: [
      'Verify post-cure differential scanning calorimetry (DSC) coupon confirms glass transition temperature Tg >= 75C prior to mold release.',
      'Introduce regulated dry compressed air wedges at mold parting flanges and lift cured hull shell using spreader-beam overhead crane.',
      'Seat demolded port and starboard hulls into laser-leveled cradle jigs and measure deadweight mass via calibrated crane load cells.',
      'Execute phased-array ultrasonic (PAUT) C-scan inspection across high-load keel, daggerboard trunk, and crossbeam root zones.',
      'Trim perimeter hull sheer flanges to CNC scribe lines using dust-extracted diamond routers and seal cut edges with neat epoxy.'
    ]
  },
  {
    id: 'cat-05',
    branch: 'Structural Bulkheads & Crossbeams',
    category: 'Structural',
    type: 'JSON',
    name: '05_Transverse_Beam_And_Bulkhead_Bond.json',
    standardRef: 'ISO 12215-5 / ISO 12215-9 (Sailing/Power Multihull Appendages & Crossbeams)',
    acceptanceCriteria: 'Bondline gap 3.0-6.0 mm; bulkhead squareness <= 1.0 mm; secondary carbon tabbing cured at 60 C',
    verificationRecord: 'Bondline gap gauge sheet, lap-shear witness coupon log, thermal cure profile',
    content: JSON.stringify({
      adhesive: 'Toughened Marine Structural Epoxy Paste (Spabond 340LV / Plexus MA590)',
      surface_prep: '80-grit mechanical abrasion, HEPA vacuuming, and denatured solvent wipe',
      secondary_tabbing: '4-ply biaxial carbon fiber [+/-45] wet-laminated over radiused adhesive fillets',
      cure_cycle: '60C for 8 hours via PID-controlled silicone heating blankets'
    }, null, 2),
    status: 'Pending',
    parameters: {
      adhesiveSystem: 'Spabond 340LV Toughened Epoxy',
      bondlineThicknessMm: '4.5',
      cureTempC: '60',
      fastenerTorqueNm: '35'
    },
    tasks: [
      'Trim infused carbon/PET bulkheads and forward/aft crossbeams to hull interior datum templates using diamond abrasive wheels.',
      'Abrade bonding flanges with 80-grit discs to expose fresh fiber texture, vacuum dust, and degrease with residue-free solvent.',
      'Dispense toughened marine structural epoxy paste with 4.5mm spacer beads using pneumatic plural-component mixer guns.',
      'Lower transverse bulkheads and main crossbeams into hull slots via gantry crane; verify alignment and squareness within 1.0 mm.',
      'Apply radiused structural fillets, wet-laminate secondary biaxial carbon tabbing plies, and cure at 60C for 8 hours.'
    ]
  },
  {
    id: 'cat-06',
    branch: 'Interior Layout & Modules',
    category: 'Interior',
    type: 'GLTF',
    name: '06_Interior_Cabin_Modular_Layout.gltf',
    standardRef: 'ISO 12217-2 (Stability & Buoyancy) / ISO 15085 (Guardrails & Footstops)',
    acceptanceCriteria: 'Module CG offset <= 15 mm from weight budget; positive storm latches >= 150 N holding force',
    verificationRecord: '3D laser interior fit-out scan & cabin module mass audit log',
    content: JSON.stringify({
      asset: { version: '2.0', generator: 'Marine-PLM glTF 2.0 Exporter' },
      scene: 0,
      scenes: [{ nodes: [0, 1, 2] }],
      nodes: [
        { name: 'SaloonSettee_CarbonModule', extras: { mass_kg: 42.5 } },
        { name: 'HelmNavStation_Ergonomics', extras: { mass_kg: 31.0 } },
        { name: 'GalleyMarineInduction_Pod', extras: { mass_kg: 48.0 } }
      ]
    }, null, 2),
    status: 'Pending',
    parameters: {
      moduleMaterial: 'Carbon-Nomex Sandwich Composite',
      latchRetentionForceN: '150',
      floorIsolationMount: 'Elastomeric Marine Acoustic Pad'
    },
    tasks: [
      'Position pre-assembled interior cabin modules into hull datum jigs and verify clearance gaps against structural liners.',
      'Bond lightweight composite sole panels onto elastomeric vibration-damping isolators with captive titanium threaded inserts.',
      'Anchor saloon settee frames and helm navigation consoles, routing shielded cable raceways through integrated bulkheads.',
      'Install marine positive-locking push-button cabinetry latches rated for >= 150 N offshore slamming acceleration loads.',
      'Execute interior 3D laser scan to confirm berth dimensions, escape hatch clearances (ISO 9094), and weight-budget compliance.'
    ]
  },
  {
    id: 'cat-07',
    branch: 'Lightweight Furniture',
    category: 'Interior',
    type: 'STEP',
    name: '07_Nomex_Honeycomb_Furniture_Panels.step',
    standardRef: 'ISO 10303-21 AP242 / ASTM C393 (Sandwich Flexural Properties)',
    acceptanceCriteria: 'Flat-wise peel strength >= 4.5 N/mm; edge potting density >= 0.55 g/cm3; zero telegraphing',
    verificationRecord: 'Press cycle temperature/pressure chart & insert pull-out torque log',
    content: 'ISO 10303-21 AP242 - Lightweight Saloon Table and Berth Core Assembly. Aramid Nomex honeycomb (cell size 3.2mm, density 48 kg/m3) bonded between 0.5mm HPL skins with syntactic epoxy hardpoint potting.',
    status: 'Pending',
    parameters: {
      honeycombCellSizeMm: '3.2',
      coreDensityKgM3: '48',
      skinThicknessMm: '0.5',
      insertPulloutLimitN: '2200'
    },
    tasks: [
      'Machine Nomex aramid honeycomb sheets to net geometry on CNC vacuum router using down-cut diamond-coated compression tooling.',
      'Rout hardpoint cavities and infill fastener perimeter zones with high-density microballoon syntactic epoxy potting compound.',
      'Hot-press high-pressure decorative laminate (HPL) skins onto honeycomb core with moisture-curing structural polyurethane adhesive.',
      'Edge-band trimmed composite panels with marine ABS thermoplastic edging applied via waterproof PUR hot-melt extrusion.',
      'Install knurled brass and stainless steel threaded inserts using calibrated torque drivers and verify pull-out resistance.'
    ]
  },
  {
    id: 'cat-08',
    branch: 'Flame-Retardant Upholstery',
    category: 'Interior',
    type: 'JSON',
    name: '08_IMO_ISO9094_Upholstery_Cert.json',
    standardRef: 'ISO 9094 (Small Craft Fire Protection) / IMO 2010 FTP Code Part 8',
    acceptanceCriteria: 'Pass smoldering cigarette & match-flame ignition tests; zero flaming droplets; permanent FR label affixed',
    verificationRecord: 'Accredited fire test lab certificate (FTP Part 8 / EN 1021-1 & 2) & batch sewing log',
    content: JSON.stringify({
      fabric: '100% Recycled Marine Wool (520 g/m2, inherently flame-retardant)',
      flammability_standards: ['ISO 9094:2022', 'IMO 2010 FTP Code Part 8', 'EN 1021-1/2'],
      foam_core: 'CMHR (Combustion Modified High Resilience) marine foam with breathable waterproof liner'
    }, null, 2),
    status: 'Pending',
    parameters: {
      fabricWeightGsm: '520',
      flammabilityStandard: 'ISO 9094 / IMO FTP Part 8',
      foamGrade: 'CMHR Marine Grade'
    },
    tasks: [
      'Nest and cut recycled marine wool upholstery patterns on CNC conveyor cutter to maintain grain alignment and low waste.',
      'Encase CMHR polyurethane foam cores inside breathable waterproof marine barrier liners prior to cover installation.',
      'Sew structural seams using UV-stabilized PTFE/aramid thread with double top-stitching on high-wear cushion edges.',
      'Attach permanent flame-retardant compliance labels referencing ISO 9094 and IMO FTP Code Part 8 lot numbers.',
      'Install fitted cushions into saloon and berth recesses using marine hook-and-loop retaining strips.'
    ]
  },
  {
    id: 'cat-09',
    branch: 'HVAC & ERV Ventilation',
    category: 'Interior',
    type: 'JSON',
    name: '09_HVAC_And_Enthalpy_ERV_Spec.json',
    standardRef: 'ISO 5149 (Refrigeration Safety) / ISO 12216 & ISO 9093 (Seacocks & Through-Hulls)',
    acceptanceCriteria: 'R-32 pressure test >= 4.2 MPa; vacuum decay <= 50 microns; A2L leak sensor trip <= 10% LFL',
    verificationRecord: 'Nitrogen pressure test certificate, digital micron gauge log, A2L detector calibration sheet',
    content: JSON.stringify({
      unit: '24,000 BTU Variable-Speed Inverter Marine Chiller / Heat Pump (Dual Zone)',
      ventilation: 'Dual-Core Enthalpy Energy Recovery Ventilator (ERV) with HEPA filtration',
      refrigerant: 'R-32 (A2L Low GWP 675) with integrated A2L leak detector & exhaust interlock',
      airflow_cfm: 240
    }, null, 2),
    status: 'Pending',
    parameters: {
      btuCapacity: '24000',
      refrigerantType: 'R-32 (A2L)',
      proofPressureMpa: '4.2',
      airflowCfm: '240'
    },
    tasks: [
      'Mount variable-speed marine inverter compressor on elastomeric shock mounts inside sealed acoustic machinery compartment.',
      'Route closed-cell insulated marine air ducting from enthalpy ERV core to cabin supply/return plenums.',
      'Plumb raw-water cooling loop via ISO 9093 bronze/composite seacock, duplex basket strainer, and magnetic-drive seawater pump.',
      'Install A2L refrigerant leak sensors interlocked with compartment purge blower and wire zone thermostats to NMEA 2000 gateway.',
      'Pressure-test R-32 refrigerant circuit at 4.2 MPa with dry nitrogen per ISO 5149 and evacuate below 250 microns prior to charging.'
    ]
  },
  {
    id: 'cat-10',
    branch: 'Domotics & Lighting Bus',
    category: 'Interior',
    type: 'STEP',
    name: '10_NMEA2000_Domotics_And_Lighting_Bus.step',
    standardRef: 'ISO 10133 (Small Craft DC Systems) / IEC 61162-3 (NMEA 2000) / ABYC E-11',
    acceptanceCriteria: 'Voltage drop <= 3% on critical nav loads (<= 10% general); bus LEN within power budget; IP65+ enclosures',
    verificationRecord: 'NMEA 2000 network analyzer bus-load report & circuit breaker trip-curve schedule',
    content: 'ISO 10303-21 AP242 - 24V DC Digital Switching Modules, PWM Dimmable LED Extrusions, and Glass-Bridge MFD Enclosures over NMEA 2000 (IEC 61162-3) backbone.',
    status: 'Pending',
    parameters: {
      busProtocol: 'NMEA 2000 (IEC 61162-3)',
      operatingVoltageV: '24V DC',
      maxVoltageDropPct: '3.0',
      enclosureIpRating: 'IP66'
    },
    tasks: [
      'Pull UL 1426 / ISO 10133 marine-grade tinned copper conductors through segregated low-voltage wireways away from 800V HV runs.',
      'Install 24V DC PWM dimmable LED luminaires in anodized aluminum heat-sink channels along cabin coves and deck courtesy zones.',
      'Mount IP66-rated digital switching power distribution modules and 7-inch glass helm control displays.',
      'Assign NMEA 2000 device instances, PGN filters, and Load Equivalency Numbers (LEN) across lighting, bilge, and tank sensors.',
      'Verify full-load voltage drop <= 3% on navigation circuits and run 24-hour NMEA 2000 bus error-frame stress test.'
    ]
  },
  {
    id: 'cat-11',
    branch: 'HV Battery Pack Assembly',
    category: 'Electrical',
    type: 'JSON',
    name: '11_800V_LiFePO4_Battery_Pack_BOM.json',
    standardRef: 'ISO 16315 (Electric Propulsion) / IEC 62619 / ABYC E-13 / UN 38.3',
    acceptanceCriteria: 'Cell delta-V <= 0.5 mV; insulation resistance >= 500 Ohm/V (>= 400 kOhm); IP67 enclosure & thermal vent duct',
    verificationRecord: 'Cell OCV/IR matching matrix, coolant pressure log, IMD isolation verification report',
    content: JSON.stringify({
      nominal_voltage_v: 800.0,
      capacity_kwh: 160.0,
      cell_chemistry: 'Prismatic 100Ah Lithium Iron Phosphate (LiFePO4, IEC 62619 certified)',
      safety_architecture: 'Dual-pole HV contactors, pyrotechnic fuse, active IMD (> 500 Ohm/V), overboard gas vent'
    }, null, 2),
    status: 'Pending',
    parameters: {
      packVoltageV: '800',
      energyKwh: '160',
      minIsolationResistanceKohm: '400',
      enclosureRating: 'IP67 Marine'
    },
    tasks: [
      'Grade prismatic LiFePO4 cells by AC internal resistance and open-circuit voltage within a 0.5 mV matching window.',
      'Assemble compressed cell modules inside IP67 marine aluminum housings with ceramic thermal barriers and dielectric liners.',
      'Laser-weld laminated copper busbars, install optical-isolated cell monitoring boards, and wire dual-pole HV contactors + pyrofuse.',
      'Pressure-test liquid-cooling cold plates at 1.5 bar for 15 minutes and connect overboard thermal-runaway exhaust ducting.',
      'Verify Insulation Monitoring Device (IMD) fault detection threshold >= 500 Ohm/V and log full charge/discharge thermal profiles.'
    ]
  },
  {
    id: 'cat-12',
    branch: 'BMS Firmware & SBOM Signing',
    category: 'Firmware',
    type: 'JSON',
    name: '12_BMS_Firmware_Signed_Release_SBOM.json',
    standardRef: 'IEC 61508 SIL-2 / ISO 26262 ASIL-C / CycloneDX v1.5 SBOM',
    acceptanceCriteria: 'ECDSA-P256 signature valid; SHA-256 hash match; HIL contactor trip <= 20 ms on over-temp/over-volt',
    verificationRecord: 'Signed CycloneDX SBOM artifact, HIL fault-injection report, flash lock-bit audit',
    content: JSON.stringify({
      firmware_version: 'v2.4.1-marine-sil2',
      sha256_digest: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      signing_algorithm: 'ECDSA-P256 Hardware Root-of-Trust',
      target_mcu: 'STM32H753 Dual-Core Lockstep Monitor + STM32F469 Slave Nodes'
    }, null, 2),
    status: 'Pending',
    parameters: {
      targetMcu: 'STM32H753 / STM32F469',
      safetyIntegrityLevel: 'IEC 61508 SIL-2',
      maxFaultTripMs: '20',
      sbomFormat: 'CycloneDX v1.5'
    },
    tasks: [
      'Connect isolated SWD programming interface to master BMS controller and verify 3.3V logic rail noise < 15 mV.',
      'Erase flash sectors, program signed binary image, and verify ECDSA-P256 bootloader signature and SHA-256 digest.',
      'Execute Hardware-in-the-Loop (HIL) fault injection for cell over-voltage, isolation loss, and coolant loss; verify contactor trip <= 20 ms.',
      'Enable RDP Level-2 debug readout protection fuses and archive CycloneDX SBOM in vessel configuration management vault.',
      'Validate CAN-FD / NMEA 2000 propulsion telemetry frames for State-of-Charge (SoC), State-of-Health (SoH), and derating limits.'
    ]
  },
  {
    id: 'cat-13',
    branch: 'Propulsion Pods',
    category: 'Propulsion',
    type: 'GLTF',
    name: '13_Axial_Flux_Motor_Leg_Assembly.gltf',
    standardRef: 'ISO 16315 (Electric Propulsion) / IEC 60034-5 (IP68 Submersible Rating)',
    acceptanceCriteria: 'Submersible seal pressure test >= 1.5 bar; phase-to-phase resistance balance <= 1.0%; vibration <= 1.8 mm/s',
    verificationRecord: 'Submersion pressure decay log, Megger winding insulation test, dynamometer back-EMF report',
    content: JSON.stringify({
      asset: { version: '2.0', generator: 'Propulsion-CAD glTF 2.0 Exporter' },
      scenes: [{ nodes: [0, 1] }],
      nodes: [
        { name: 'Port_AxialFlux_125kW_Pod', extras: { ip_rating: 'IP68', coolant: 'Synthetic Dielectric Ester' } },
        { name: 'Starboard_AxialFlux_125kW_Pod', extras: { ip_rating: 'IP68', coolant: 'Synthetic Dielectric Ester' } }
      ]
    }, null, 2),
    status: 'Pending',
    parameters: {
      continuousPowerKw: '125',
      housingAlloy: '5083-H116 / Al-Mg-Sc Marine',
      ingressRating: 'IP68 Submersible',
      sealTestPressureBar: '1.5'
    },
    tasks: [
      'Machine propulsion pod housings from corrosion-resistant marine aluminum billets and apply marine anodizing + epoxy barrier coat.',
      'Assemble axial-flux stators, permanent magnet rotors, ceramic-faced dual mechanical shaft seals, and marine sacrificial anodes.',
      'Fill motor and planetary reduction housing with synthetic dielectric cooling oil and pressure-test shaft seals at 1.5 bar.',
      'Mount pods to transom reinforcement plates using titanium studs and waterproof steering actuators with redundant rudder feedback.',
      'Run bench spin test to verify winding insulation (> 100 MOhm at 1000V), back-EMF symmetry, and bearing vibration <= 1.8 mm/s.'
    ]
  },
  {
    id: 'cat-14',
    branch: 'Hydrofoil Actuators',
    category: 'Foils',
    type: 'STEP',
    name: '14_Retractable_T_Foil_Actuator.step',
    standardRef: 'ISO 12215-9 (Appendages) / ISO 15380 HEES (Biodegradable EAL Hydraulic Fluid)',
    acceptanceCriteria: 'Proof pressure 315 bar (1.5x working); full stroke <= 1.2 s; fluid cleanliness NAS 1638 Class 6; EAL compliant',
    verificationRecord: 'FPI non-destructive dye penetrant report, hydraulic proof-test log, particle counter certificate',
    content: 'ISO 10303-21 AP242 - Titanium Ti-6Al-4V Retractable T-Foil Daggerboard & Servo-Hydraulic Ram Assembly. Working pressure: 210 bar using ISO 15380 HEES biodegradable Environmentally Acceptable Lubricant (EAL).',
    status: 'Pending',
    parameters: {
      workingPressureBar: '210',
      actuatorAlloy: 'Titanium Ti-6Al-4V',
      hydraulicFluid: 'ISO 15380 HEES Biodegradable EAL',
      maxStrokeTimeSec: '1.2'
    },
    tasks: [
      'Inspect forged Titanium Ti-6Al-4V foil struts and pivot pins via fluorescent penetrant inspection (FPI) per ASTM E1417.',
      'Assemble stainless-steel manifold block, proportional servo valves, counterbalance lock valves, and LVDT position sensors.',
      'Flush hydraulic circuit with ISO 15380 HEES biodegradable synthetic ester fluid (EAL) until particle count meets NAS 1638 Class 6.',
      'Install T-foil daggerboard cassettes into reinforced hull trunks with dual-lip PTFE/FKM wiper seals and galvanic isolation sleeves.',
      'Proof-test circuit to 315 bar and validate full extension/retraction cycle time <= 1.2 seconds under simulated side-load.'
    ]
  },
  {
    id: 'cat-15',
    branch: 'Certification & HIN',
    category: 'Regulatory',
    type: 'JSON',
    name: '15_ISO_12215_12217_CE_Category_A.json',
    standardRef: 'EU RCD 2013/53/EU (CE Cat A) / 33 CFR 181.25 (HIN) / ISO 12217-2 / ISO 16315',
    acceptanceCriteria: 'Valid 12-char HIN; ISO 12217-2 stability & reserve buoyancy pass; Notified Body Module B+F certificate',
    verificationRecord: 'EU Declaration of Conformity (DoC), Notified Body Examination Certificate, HIN impression photo',
    content: JSON.stringify({
      standards_applied: [
        'ISO 12215-5 & -9 (Multihull Scantlings & Appendages)',
        'ISO 12217-2 (Multihull Stability & Buoyancy)',
        'ISO 16315 (Small Craft Electric Propulsion)',
        'ISO 10133 & ISO 13297 (DC & AC Marine Electrical)',
        'CE Design Category A (Ocean)'
      ],
      hin_12_char: 'ABC12345B626',
      max_persons: 12,
      max_load_kg: 1850
    }, null, 2),
    status: 'Pending',
    parameters: {
      ceDesignCategory: 'Category A (Ocean)',
      hinFormat: 'ABC12345B626 (12-char ISO 10087)',
      maxPersons: '12',
      stabilityStandard: 'ISO 12217-2'
    },
    tasks: [
      'Compile Technical Construction File (TCF) covering ISO 12215 scantlings, ISO 12217-2 intact/swamped stability, and ISO 16315 HV schematics.',
      'Host Notified Body surveyor for physical hull scantling audit, watertight compartment inspection, and stability verification.',
      'Permanently engrave 12-character Hull Identification Number (ABC12345B626) into starboard transom and hidden interior hull frame per 33 CFR 181.25.',
      'Issue EU Declaration of Conformity (DoC), Builder Certificate, and ISO 10240 Owner Manual.',
      'Mount engraved CE Builder Plate and Maximum Capacity Plate at primary helm position.'
    ]
  },
  {
    id: 'cat-16',
    branch: 'Dockside Commissioning',
    category: 'QA',
    type: 'JSON',
    name: '16_Dockside_And_Sea_Trial_Protocol.json',
    standardRef: 'ISO 16315 / ISO 12217-2 / ABYC E-11 & E-13',
    acceptanceCriteria: '2500V DC Hi-Pot leakage < 1 mA; freeboard within +/- 10 mm of design waterline; foil takeoff <= 14 knots',
    verificationRecord: 'Hi-Pot dielectric certificate, deadweight freeboard survey, sea-trial telemetry log',
    content: JSON.stringify({
      hi_pot_test_v_dc: 2500,
      max_leakage_ma: 0.5,
      design_waterline_freeboard_mm: 920,
      foil_takeoff_speed_knots: 13.5,
      sea_trial_sprint_knots: 28.5,
      nav_suite: 'Simrad NSS evo3S + Halo20+ Radar + AIS Class B'
    }, null, 2),
    status: 'Pending',
    parameters: {
      hiPotVoltageVdc: '2500',
      maxLeakageMa: '0.5',
      foilTakeoffKnots: '13.5',
      maxSprintKnots: '28.5'
    },
    tasks: [
      'Conduct 2500V DC dielectric withstand (Hi-Pot) test on isolated 800V DC propulsion bus for 60 seconds with leakage < 0.5 mA.',
      'Calibrate GNSS compass, IMU attitude heading reference system, multi-beam depth transducer, AIS, and VHF DSC radio.',
      'Execute dockside wet test of automatic bilge pumps, high-water alarms, aerosol fire suppression, and COLREG navigation lights.',
      'Launch vessel into test basin; perform deadweight survey and verify port/starboard freeboard marks within +/- 10 mm of design waterline.',
      'Conduct open-water sea trial logging kW/nm efficiency, foil-borne ride height stability, turning circle, and emergency stop distance.'
    ]
  }
];

export const INITIAL_PIER_BRANCHES = [
  {
    id: 'pier-01',
    branch: 'County Zoning & Submerged Land Lease',
    category: 'County Law',
    type: 'JSON',
    name: '01_County_Submerged_Land_Lease_Zoning.json',
    standardRef: 'Local Waterfront Zoning Code / Ch. 18-21 F.A.C. Sovereignty Submerged Lands',
    acceptanceCriteria: 'Riparian setback >= 25 ft; pier length within local navigation channel limit; recorded lease executed',
    verificationRecord: 'Sealed riparian boundary survey, County Zoning Resolution, recorded Submerged Land Lease',
    content: JSON.stringify({
      zoning_designation: 'Waterfront Mixed Use (WMU)',
      lease_id: 'SLL-2026-8812',
      setback_compliance: 'Verified 25 ft riparian line setback with signed boundary survey'
    }, null, 2),
    status: 'Pending',
    parameters: {
      zoningCode: 'Waterfront Mixed Use (WMU)',
      riparianSetbackFt: '25',
      leaseTermYears: '30'
    },
    tasks: [
      'Commission licensed surveyor to certify mean high water line (MHWL) and riparian property line extensions.',
      'Submit submerged land lease and waterfront site plan application to county zoning and marine advisory board.',
      'Publish statutory public notice and mail certified notices to adjacent waterfront property owners.',
      'Present engineering layout at county commissioners hearing to secure waterfront structure and boathouse height approvals.',
      'Execute and record sovereignty submerged land lease agreement with county clerk and comptroller.'
    ]
  },
  {
    id: 'pier-02',
    branch: 'State Coastal Environmental Permit',
    category: 'State Law',
    type: 'JSON',
    name: '02_State_DEP_Coastal_Resource_Permit.json',
    standardRef: 'Ch. 62-330 F.A.C. (Environmental Resource Permitting) / Coastal Zone Management Act',
    acceptanceCriteria: 'Zero direct seagrass shading/impact; turbidity <= 29 NTU above background; active protected-species watch',
    verificationRecord: 'Benthic seagrass survey, DEP ERP Permit, daily turbidity & manatee watch logs',
    content: JSON.stringify({
      state_agency: 'Department of Environmental Protection (DEP)',
      environmental_rule: 'Ch. 62-330 F.A.C. Environmental Resource Permitting',
      benthic_mitigation: 'Elevated grated decking (>= 43% open area) & minimum 5 ft buffer from Halodule seagrass beds'
    }, null, 2),
    status: 'Pending',
    parameters: {
      stateAgency: 'Department of Environmental Protection',
      ruleReference: 'Ch. 62-330 F.A.C.',
      maxTurbidityNtuDelta: '29',
      gratedDeckOpenPct: '45'
    },
    tasks: [
      'Conduct in-water benthic resource survey during growing season to delineate seagrass beds, oysters, and mangroves.',
      'Submit Environmental Resource Permit (ERP) application incorporating light-transmitting grated decking over shallow zones.',
      'Deploy weighted floating turbidity curtains around work perimeter and monitor NTU levels twice daily during pile installation.',
      'Enforce dedicated protected-species (manatee/sea turtle) observer protocol with mandatory 50-foot shutdown radius.',
      'Obtain formal DEP Environmental Resource Permit and Coastal Zone Consistency determination.'
    ]
  },
  {
    id: 'pier-03',
    branch: 'Federal USACE Rivers & Harbors Permit',
    category: 'Federal Law',
    type: 'JSON',
    name: '03_Federal_USACE_Section10_Permit.json',
    standardRef: '33 U.S.C. 403 (Rivers & Harbors Act Sec. 10) / 33 U.S.C. 1344 (CWA Sec. 404) / ESA Sec. 7',
    acceptanceCriteria: 'Channel clearance >= federal navigation setback; SHPO & NMFS ESA Section 7 concurrence issued',
    verificationRecord: 'USACE LOP / Regional General Permit authorization letter & posted site placard',
    content: JSON.stringify({
      federal_agency: 'U.S. Army Corps of Engineers (USACE)',
      statutes: 'Section 10 of Rivers and Harbors Act & Section 404 of Clean Water Act',
      authorization_instrument: 'Regional General Permit (RGP) / Letter of Permission (LOP) for New Pier & Boathouse'
    }, null, 2),
    status: 'Pending',
    parameters: {
      authorizationType: 'USACE Regional General Permit / LOP',
      statutes: 'Section 10 & Section 404',
      esaConsultation: 'NMFS JaxBO / Section 7'
    },
    tasks: [
      'Submit Joint Application (ENG Form 4345) with scaled plan/section drawings showing distance to federal navigation channel.',
      'Complete National Historic Preservation Act Section 106 cultural screening with State Historic Preservation Officer (SHPO).',
      'Satisfy Endangered Species Act (ESA) Section 7 / NMFS construction conditions (pile-driving soft-start & noise attenuation).',
      'Receive formal USACE written authorization (Regional General Permit or Letter of Permission) with special conditions.',
      'Post federal permit authorization placard visibly at waterfront access point prior to marine mobilization.'
    ]
  },
  {
    id: 'pier-04',
    branch: 'Bathymetric Hydrographic Survey',
    category: 'Survey',
    type: 'JSON',
    name: '04_Bathymetric_Hydrographic_Survey.json',
    standardRef: 'USACE EM 1110-2-1003 (Hydrographic Surveying) / IHO S-44 Order 1a',
    acceptanceCriteria: 'Vertical sounding accuracy <= +/- 0.15 m; minimum keel clearance >= 1.2 m at MLLW; benchmarks tied to NAVD88',
    verificationRecord: 'NAVD88/MLLW georeferenced sounding chart & sub-bottom sediment thickness profile',
    content: JSON.stringify({
      depth_range_mllw_ft: '5.5 to 8.8 feet at Mean Lower Low Water (MLLW)',
      substrate_type: 'Silty-sand overburden (6 ft) over competent limestone bedrock shelf',
      seagrass_buffer_ft: 15.0,
      vertical_datum: 'NAVD88 / MLLW'
    }, null, 2),
    status: 'Pending',
    parameters: {
      surveyLineSpacingM: '5.0',
      minDepthMllwFt: '5.5',
      sonarFrequencyKhz: '200',
      verticalDatum: 'NAVD88 / MLLW'
    },
    tasks: [
      'Mobilize RTK-GNSS survey vessel equipped with calibrated 200 kHz multibeam echosounder and bar-check velocity profiler.',
      'Run 5-meter spaced survey transects across pier footprint and approach fairway referenced to NAVD88 and local MLLW.',
      'Acquire sub-bottom chirp profiler lines to map sediment thickness above limestone bedrock refusal.',
      'Produce CAD/GIS bathymetric contour drawings confirming >= 1.2 m under-keel clearance for catamaran draft at MLLW.',
      'Set two permanent onshore control monuments for horizontal and vertical pile-layout verification.'
    ]
  },
  {
    id: 'pier-05',
    branch: 'Geotechnical Boring & Pile Design',
    category: 'Engineering',
    type: 'JSON',
    name: '05_Geotechnical_Refusal_Boring_Log.json',
    standardRef: 'ASTM D1586 (SPT Boring) / ASCE 61 (Seismic/Marine Piers) / ACI 318',
    acceptanceCriteria: 'Ultimate axial compression >= 25 tons (FS >= 2.0); uplift capacity >= 12 tons for 160 mph wind',
    verificationRecord: 'PE-sealed geotechnical boring log, rock core UCS report, lateral/uplift pile calculation package',
    content: JSON.stringify({
      refusal_depth_ft: 18.5,
      ultimate_pile_capacity_tons: 25.0,
      uplift_capacity_tons: 12.5,
      strata_summary: '0-6ft soft silty sand, 6-18.5ft dense shelly sand (SPT N=32), refusal on Miami Oolite Limestone'
    }, null, 2),
    status: 'Pending',
    parameters: {
      refusalDepthFt: '18.5',
      ultimateCapacityTons: '25.0',
      upliftCapacityTons: '12.5',
      bearingStratum: 'Miami Limestone'
    },
    tasks: [
      'Deploy spud-barge drill rig to execute Standard Penetration Test (SPT, ASTM D1586) borings at corners of pier and boathouse.',
      'Log blow counts (N-values) every 2.5 feet and retrieve HQ rock core samples upon limestone refusal.',
      'Perform laboratory Unconfined Compressive Strength (UCS, ASTM D7012) tests on limestone cores and chloride/sulfate soil tests.',
      'Calculate allowable axial compression, hurricane uplift, and lateral wave-load capacities per pile bent.',
      'Issue geotechnical engineering report sealed by a licensed Professional Engineer (PE).'
    ]
  },
  {
    id: 'pier-06',
    branch: 'Marine Piling Installation',
    category: 'Structural',
    type: 'GLTF',
    name: '06_Marine_Piling_Layout_And_Detail.gltf',
    standardRef: 'AWPA UC5B/UC5C (Marine Piling) / ASTM D25 / ASTM D4945 (Dynamic Pile Testing)',
    acceptanceCriteria: 'Plumbness <= 1% (1/8 in/ft); plan tolerance <= 50 mm; PDA verified capacity >= 25 tons; HDPE wrap installed',
    verificationRecord: 'Pile driving blow-count log, PDA dynamic test report, cut-off elevation survey',
    content: JSON.stringify({
      asset: { version: '2.0', generator: 'Marine-Structural glTF 2.0 Exporter' },
      scenes: [{ nodes: [0] }],
      nodes: [
        {
          name: 'CCA_UC5C_SouthernYellowPine_Piling_Bent',
          extras: { retention_lbs_cuft: 2.5, standard: 'AWPA UC5C / ASTM D25', tidal_barrier: '30-mil HDPE Wrap' }
        }
      ]
    }, null, 2),
    status: 'Pending',
    parameters: {
      treatmentStandard: 'AWPA UC5C (2.5 lbs/cu.ft CCA)',
      buttDiameterInches: '12',
      minBearingTons: '25.0',
      tidalProtection: '30-mil HDPE Pile Wrap'
    },
    tasks: [
      'Inspect AWPA UC5C marine-treated Southern Yellow Pine pilings (12-inch min butt, ASTM D25) for treatment assay tags and straightness.',
      'Position crane-suspended vibratory and impact hammer leads using RTK-GPS template frames within 50 mm plan tolerance.',
      'Drive pilings to limestone refusal using soft-start protocol and verify >= 25-ton capacity via Pile Driving Analyzer (ASTM D4945).',
      'Cut piling heads to datum elevation, treat cut end-grain with copper naphthenate, and install 30-mil HDPE tidal-zone barrier wraps.',
      'Install UHMW polyethylene rubbing strips and heavy-duty marine D-fenders along mooring bents.'
    ]
  },
  {
    id: 'pier-07',
    branch: 'Concrete Pile Caps',
    category: 'Structural',
    type: 'STEP',
    name: '07_Concrete_Cap_Rebar_Cage.step',
    standardRef: 'ACI 318 (Exposure Class C2/S3) / ASTM A775 (Epoxy Rebar) / ASTM C39',
    acceptanceCriteria: '28-day compressive strength >= 5,000 psi; w/cm <= 0.40; clear concrete cover >= 3.0 in; slump 4-6 in',
    verificationRecord: 'Concrete batch tickets, air/slump field log, 7-day & 28-day cylinder break reports',
    content: 'ISO 10303-21 AP242 - Marine Pile Cap Reinforcing Cage & Formwork. Concrete: 5,000 PSI (35 MPa) Type II/V Portland cement + 8% silica fume, w/cm = 0.38, ASTM A775 epoxy-coated rebar with 3.0-inch marine cover.',
    status: 'Pending',
    parameters: {
      concreteStrengthPsi: '5000',
      maxWaterCementRatio: '0.38',
      clearCoverInches: '3.0',
      rebarSpec: 'ASTM A775 Epoxy-Coated'
    },
    tasks: [
      'Fabricate ASTM A775 epoxy-coated rebar cages in onshore jigs, patching all cut ends with field-applied epoxy coating.',
      'Set cages over piling heads on marine polymer chairs to guarantee >= 3.0 inches of clear concrete cover on all faces.',
      'Erect watertight marine formwork boxes above splash zone and brace against tidal current and boat wake loads.',
      'Place 5,000 PSI silica-fume marine concrete (w/cm <= 0.38), consolidate with internal vibrators, and cast ASTM C31 test cylinders.',
      'Wet-cure concrete for 7 days, verify cylinder breaks meet design strength, strip forms, and apply penetrating silane sealer.'
    ]
  },
  {
    id: 'pier-08',
    branch: 'Boathouse Superstructure',
    category: '3D Scene',
    type: 'GLTF',
    name: '08_Boathouse_Truss_And_Canopy.gltf',
    standardRef: 'ASCE 7 (160 mph Ultimate Wind Speed) / ADM (Aluminum Design Manual) / AWS D1.2',
    acceptanceCriteria: 'AWS D1.2 weld VT/PT pass; 316L SS anchor torque verified; roof uplift rating >= 160 mph (Exposure D)',
    verificationRecord: 'AWS D1.2 structural weld inspection log, fastener torque sheet, PE wind-load certification',
    content: JSON.stringify({
      asset: { version: '2.0', generator: 'Boathouse-BIM glTF 2.0 Exporter' },
      scenes: [{ nodes: [0, 1, 2] }],
      nodes: [
        { name: '6061_T6_MarineTruss_Frame', extras: { weld_code: 'AWS D1.2', wind_design: 'ASCE 7 160 mph Exp D' } },
        { name: 'StandingSeam_MarineRoof_Canopy' },
        { name: 'OSHA_Perimeter_Handrails_And_Cleats' }
      ]
    }, null, 2),
    status: 'Pending',
    parameters: {
      trussAlloy: '6061-T6 Structural Aluminum',
      designWindSpeedMph: '160',
      exposureCategory: 'ASCE 7 Exposure D',
      fastenerGrade: '316L Stainless w/ Tef-Gel'
    },
    tasks: [
      'Inspect shop-welded 6061-T6 marine aluminum roof trusses per AWS D1.2 structural aluminum welding code.',
      'Hoist trusses onto concrete pile caps with floating crane and anchor using 316L stainless steel epoxy-set anchor rods.',
      'Isolate dissimilar aluminum-to-stainless interfaces with PTFE washers and marine anti-galvanic paste (Tef-Gel).',
      'Install marine-coated standing-seam roof panels with continuous concealed clips rated for ASCE 7 160 mph Exposure D uplift.',
      'Install perimeter guardrails (42-inch height, 200-lb load rating), 12-inch cast aluminum cleats, and USCG life-ring station.'
    ]
  },
  {
    id: 'pier-09',
    branch: 'Bifacial Solar Array',
    category: 'Utilities',
    type: 'JSON',
    name: '09_Solar_Bifacial_Array_Spec.json',
    standardRef: 'NEC Article 690 & 705 (NFPA 70) / UL 61730 / UL 1741 SB / UL 9540',
    acceptanceCriteria: 'String Voc within inverter window at min ambient temp; rapid-shutdown <= 30V in 30s; UL 9540 ESS clearance',
    verificationRecord: 'IV-curve commissioning trace, rapid-shutdown test log, utility interconnection PTO letter',
    content: JSON.stringify({
      capacity_kw_dc: 6.0,
      panel_type: '15x 400W Bifacial Monocrystalline N-Type (UL 61730, IEC 61701 Salt-Mist Severity 6)',
      inverter: 'Hybrid Grid-Tied Inverter (UL 1741 SB) + 20 kWh LiFePO4 ESS (UL 9540 / UL 9540A)'
    }, null, 2),
    status: 'Pending',
    parameters: {
      arrayCapacityKw: '6.0',
      saltMistCert: 'IEC 61701 Severity 6',
      essStandard: 'UL 9540 / UL 9540A',
      tiltAngleDeg: '18'
    },
    tasks: [
      'Attach non-penetrating standing-seam roof clamps and marine anodized racking rails at 18-degree south-facing azimuth.',
      'Mount IEC 61701 Severity 6 salt-mist certified 400W bifacial panels with module-level rapid-shutdown (NEC 690.12) transmitters.',
      'Route USE-2 / PV wire inside Schedule 80 PVC / liquid-tight nonmetallic conduit to NEMA 4X inverter enclosure.',
      'Install UL 1741 SB hybrid inverter and UL 9540 20 kWh LiFePO4 battery cabinet above design flood elevation (DFE).',
      'Verify open-circuit string voltages, test 30-second rapid shutdown, and obtain utility Permission to Operate (PTO).'
    ]
  },
  {
    id: 'pier-10',
    branch: 'Marine Subpanel & ELCI',
    category: 'Utilities',
    type: 'JSON',
    name: '10_Marine_Subpanel_ELCI_Protection.json',
    standardRef: 'NEC Article 555 (Marinas & Boatyards) / NFPA 303 / UL 1598A',
    acceptanceCriteria: 'ELCI trip <= 30 mA within 100 ms; insulation resistance >= 100 MOhm at 500V DC; datum plane >= DFE + 2 ft',
    verificationRecord: 'ELCI trip-time test log, 500V Megger insulation log, electrical AHJ inspection sign-off',
    content: JSON.stringify({
      service: '100A 240V Single-Phase Marine Feeder from Shore Isolation Transformer',
      nec_compliance: 'NEC Article 555.35 (30 mA Ground-Fault Protection) & NFPA 303',
      elci_trip_current_ma: 30,
      enclosure_standard: 'NEMA 4X 316 Stainless Steel mounted above Electrical Datum Plane'
    }, null, 2),
    status: 'Pending',
    parameters: {
      serviceAmperage: '100A 240V Single Phase',
      elciTripMa: '30',
      enclosureRating: 'NEMA 4X 316 Stainless',
      minMeggerMohm: '100'
    },
    tasks: [
      'Mount NEMA 4X 316 stainless steel distribution panel at least 24 inches above the NEC 555 Electrical Datum Plane.',
      'Install 100A main breaker and branch feeders protected by UL 1053 / NEC 555.35 30 mA Equipment Leakage Circuit Interrupters (ELCI).',
      'Pull marine-grade tinned copper feeder conductors with continuous equipment grounding conductor from shore service disconnect.',
      'Bond all metallic pier structural frames, cleats, and enclosures to the shore grounding electrode system (no underwater sacrificial anodes tied to AC ground).',
      'Execute 500V DC Megger insulation test (>= 100 MOhm) and calibrated RCD/ELCI trip-time verification before energizing.'
    ]
  },
  {
    id: 'pier-11',
    branch: 'DC Fast Charger Commissioning',
    category: 'Equipment',
    type: 'GLB',
    name: '11_IP67_800V_DC_Fast_Charger_Pedestal.glb',
    standardRef: 'UL 2202 (DC EV Charging) / ISO 15118-2 & -20 / NEC 625 & 555 / ASTM B117',
    acceptanceCriteria: 'Output range 200-920V DC (50 kW); ground monitor continuity <= 0.1 Ohm; emergency stop trip < 50 ms',
    verificationRecord: 'UL 2202 field commissioning checklist, ISO 15118 PLC handshake trace, E-stop functional log',
    content: '[BINARY GLB ASSET - 50kW 200-920V DC Marine Fast Charger Pedestal, NEMA 4X / IP66-IP67 ASTM B117 Salt-Fog Rated, CCS1 Liquid-Sealed Marine Connector, ISO 15118-20]',
    status: 'Pending',
    parameters: {
      chargerPowerKw: '50',
      dcVoltageRangeV: '200-920V DC',
      communicationProtocol: 'ISO 15118-20 / OCPP 2.0.1',
      enclosureCert: 'NEMA 4X / IP67 / ASTM B117'
    },
    tasks: [
      'Anchor NEMA 4X / IP67 50 kW (200-920V DC) marine DC fast charger pedestal to concrete pier deck with 316L stainless wedge anchors.',
      'Terminate 480V/240V AC feeder, isolated ground-fault monitor, and shielded Cat6A Ethernet link inside sealed gland plate.',
      'Install IP67 mushroom-head Emergency Stop disconnect within sight of the slip per NEC 555.36 and NEC 625.43.',
      'Execute ISO 15118 / DIN 70121 Power Line Communication (PLC) charging handshake and 800V DC ramp test with catamaran BMS.',
      'Verify revenue-grade kWh metering accuracy, RFID access control, and OCPP 2.0.1 remote fault telemetry.'
    ]
  }
];