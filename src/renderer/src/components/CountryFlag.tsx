import br from "@renderer/assets/flags/br.svg";
import de from "@renderer/assets/flags/de.svg";
import fr from "@renderer/assets/flags/fr.svg";
import gb from "@renderer/assets/flags/gb.svg";
import mx from "@renderer/assets/flags/mx.svg";
import pl from "@renderer/assets/flags/pl.svg";
import ru from "@renderer/assets/flags/ru.svg";
import tr from "@renderer/assets/flags/tr.svg";
import ua from "@renderer/assets/flags/ua.svg";
import type { LanguageCountry } from "@/types/Settings";

const FLAGS: Record<LanguageCountry, string> = {
  BR: br,
  DE: de,
  FR: fr,
  GB: gb,
  MX: mx,
  PL: pl,
  RU: ru,
  TR: tr,
  UA: ua,
};

export function CountryFlag({ country }: { country: LanguageCountry }) {
  return (
    <img
      src={FLAGS[country]}
      alt=""
      draggable={false}
      className="inline-block size-[1em] shrink-0 align-middle"
    />
  );
}
