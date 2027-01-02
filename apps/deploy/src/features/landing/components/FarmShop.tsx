import { Plus } from "lucide-react";
import { SiteWindow } from "~/features/landing/components/SiteWindow";
import { DEMO_DOMAIN } from "~/features/landing/demo-deploys";

const products = [
  { name: "Potatoes, 10 kg", price: "8,00 €" },
  { name: "Eggs, 10", price: "3,20 €" },
  { name: "Birch syrup, 250 ml", price: "12,50 €" },
  { name: "Smoked cheese, 300 g", price: "7,90 €" },
];

export function FarmShop({ cheese }: { cheese: boolean }) {
  return (
    <SiteWindow domain={DEMO_DOMAIN} className="farm-shop">
      <div
        key={String(cheese)}
        data-fresh={cheese || undefined}
        className="farm-page px-5 pt-4 pb-4 sm:px-7"
      >
        <span className="farm-name text-2xl">Tamme talu</span>
        <ul className="farm-products pt-2">
          {products.map((product, index) =>
            index < 3 || cheese ? (
              <li
                key={product.name}
                data-new={index === 3 || undefined}
                className="farm-product flex items-center gap-3"
              >
                <span className="w-0 grow truncate">{product.name}</span>
                <span className="text-sm whitespace-nowrap tabular-nums">
                  {product.price}
                </span>
                <span className="farm-add grid size-8 shrink-0 place-items-center rounded-full lg:max-xl:hidden">
                  <Plus aria-hidden className="size-4" />
                </span>
              </li>
            ) : null,
          )}
        </ul>
      </div>
    </SiteWindow>
  );
}
