import { Linking } from "react-native";
import { joinLink } from "~/features/events/join-link";
import { Button } from "~/features/ui/components/Button";

/** Joins the meeting when the place is a web link, else shows the place on Soroi Map, as on the web. */
export function PlaceLink({ place }: { place: string }) {
  const join = joinLink(place);
  const url =
    join ?? `https://map.soroi.dev/?q=${encodeURIComponent(place.trim())}`;
  return (
    <Button
      label={join ? "Join" : "Map"}
      kind={join ? "primary" : "plain"}
      onPress={() => void Linking.openURL(url)}
    />
  );
}
