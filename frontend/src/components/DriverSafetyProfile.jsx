import React from "react";

function Check({ ok, label }) {
  return (
    <div className="check-row">
      <span className={`check-dot ${ok ? "ok" : "pending"}`} />
      <span>{label}</span>
    </div>
  );
}

export default function DriverSafetyProfile({ driver }) {
  if (!driver) return null;
  const p = driver.safetyProfile;
  return (
    <div className="safety-card">
      <div className="safety-header">
        <div>
          <div className="safety-name">{driver.name}</div>
          <div className="safety-vehicle">
            {driver.vehicle.year} {driver.vehicle.make} {driver.vehicle.model} ·{" "}
            {driver.vehicle.plate}
          </div>
        </div>
        <div className="safety-rating">★ {driver.rating}</div>
      </div>

      <div className="safety-grid">
        <div>
          <div className="safety-section-title">Identity</div>
          <Check ok={p.identity.govIdVerified} label="Government ID verified" />
          <Check ok={p.identity.identityVerified} label="Identity verification completed" />
        </div>
        <div>
          <div className="safety-section-title">Driving</div>
          <Check ok={p.driving.licenseVerified} label="Driver's license verified" />
          <Check ok={p.driving.drivingHistoryReviewed} label="Driving history reviewed" />
          <Check ok={p.driving.insuranceVerified} label="Insurance verified" />
        </div>
        <div>
          <div className="safety-section-title">Safety</div>
          <Check ok={p.safety.criminalRecordCheck === "Completed"} label={`Criminal record check: ${p.safety.criminalRecordCheck}`} />
          <Check ok={p.safety.vulnerableSectorScreening === "Verified"} label={`Vulnerable-sector screening: ${p.safety.vulnerableSectorScreening}`} />
          <Check ok={p.safety.childSafetyTraining === "Completed"} label={`Child-safety training: ${p.safety.childSafetyTraining}`} />
        </div>
        <div>
          <div className="safety-section-title">Vehicle</div>
          <Check ok={p.vehicle.registrationVerified} label="Registration verified" />
          <Check ok={p.vehicle.inspectionCompleted} label="Inspection completed" />
        </div>
      </div>
    </div>
  );
}
