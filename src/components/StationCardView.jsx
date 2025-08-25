import { StationCard } from "./EVChargeUI";

export default function StationCardView({ station, currentUserId, actions }) {
  // Map your station object to the presentation props
  const status = station.status; // 'free' | 'occupied' | 'maintenance' | 'booking'
  const nextText =
    status === "booking" || status === "free"
      ? station.availableUntilText // e.g., "Available until 14:30"
      : undefined;

  const lastUpdatedText = station.lastUpdatedText; // e.g., "Live" or "Updated 2m ago"
  const personName = station.occupiedByName;       // show who (optional)
  const remainingSeconds = station.remainingSeconds; // if occupied
  const confirmSeconds = station.confirmWindowSeconds; // if user's turn (e.g., 300)

  // Wire to your existing handlers (no logic changes)
  const primaryLabel =
    status === "free" ? "Mark Occupied"
    : status === "occupied" ? "Mark Free"
    : status === "booking" ? "Cancel Booking"
    : "Notify Admin";

  return (
    <StationCard
      name={station.displayName}
      status={status}
      nextText={nextText}
      lastUpdatedText={lastUpdatedText}
      personName={personName}
      remainingSeconds={remainingSeconds}
      confirmSeconds={confirmSeconds}
      onConfirmTurn={actions?.confirmTurn ? () => actions.confirmTurn(station.id) : undefined}
      primaryLabel={primaryLabel}
      onPrimary={() => actions.primary(station.id)}
      showImageButton
      onViewImage={() => actions.viewImage(station.id)}
      secondaryActions={[
        ...(actions.joinWaitlist ? [{ label: "Join Waitlist", onClick: () => actions.joinWaitlist(station.id) }] : []),
        ...(actions.leaveWaitlist ? [{ label: "Leave Waitlist", onClick: () => actions.leaveWaitlist(station.id) }] : []),
        ...(actions.availableDates ? [{ label: "Available Dates", onClick: () => actions.availableDates(station.id) }] : []),
      ]}
    />
  );
}
