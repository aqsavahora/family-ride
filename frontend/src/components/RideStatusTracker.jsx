import React from "react";

const STEPS = [
  { key: "REQUESTED", label: "Requested" },
  { key: "CHILD_CONFIRMED", label: "Child confirmed" },
  { key: "PARENT_APPROVED", label: "Parent approved" },
  { key: "DRIVER_ASSIGNED", label: "Driver assigned" },
  { key: "DRIVER_EN_ROUTE", label: "Driver en route" },
  { key: "DRIVER_ARRIVED", label: "Driver arrived" },
  { key: "CHILD_PICKED_UP", label: "Picked up" },
  { key: "RIDE_IN_PROGRESS", label: "In progress" },
  { key: "CHILD_DROPPED_OFF", label: "Dropped off" },
  { key: "RIDE_COMPLETED", label: "Completed" },
];

export default function RideStatusTracker({ status }) {
  const currentIndex = STEPS.findIndex((s) => s.key === status);

  return (
    <div className="tracker">
      {STEPS.map((step, i) => {
        const state =
          i < currentIndex ? "done" : i === currentIndex ? "current" : "pending";
        return (
          <div className={`tracker-row tracker-${state}`} key={step.key}>
            <div className="tracker-node" />
            <div className="tracker-label">{step.label}</div>
          </div>
        );
      })}
    </div>
  );
}
