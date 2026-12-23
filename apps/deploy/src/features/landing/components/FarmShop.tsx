import type { HeroScene } from "~/features/landing/hero-script";
import { Lock, Plus } from "lucide-react";
import { DEMO_DOMAIN } from "~/features/landing/demo-deploys";

const products = [
  { name: "Potatoes, 10 kg", price: "8,00 €" },
  { name: "Eggs, 10", price: "3,20 €" },
  { name: "Birch syrup, 250 ml", price: "12,50 €" },
  { name: "Smoked cheese, 300 g", price: "7,90 €" },
];

// The site that the push changes, as a visitor sees it. It has its own look on purpose.
export function FarmShop({
  scene,
}: {
  scene: Pick<HeroScene, "cheese" | "basket" | "pressed">;
}) {
  return (
    <div className="farm-shop rounded-panel shadow-menu flex min-w-0 flex-col overflow-hidden">
      <div className="px-4 pt-5 pb-4">
        <div className="farm-address rounded-control flex h-12 items-center gap-2.5 px-4 font-mono text-sm">
          <Lock aria-hidden className="size-3.5 shrink-0" />
          <span className="truncate">{DEMO_DOMAIN}</span>
        </div>
      </div>
      <div
        key={String(scene.cheese)}
        data-fresh={scene.cheese || undefined}
        className="farm-page flex flex-1 flex-col px-5 pt-5 pb-6 sm:px-7"
      >
        <div className="flex items-baseline justify-between gap-4 pb-3">
          <span className="farm-name text-2xl">Tamme talu</span>
          <span className="text-sm">
            Basket{" "}
            <span
              key={scene.basket}
              className="farm-count inline-block min-w-4 font-semibold tabular-nums"
            >
              {scene.basket}
            </span>
          </span>
        </div>
        <ul className="min-h-52">
          {products.map((product, index) =>
            index < 3 || scene.cheese ? (
              <li
                key={product.name}
                data-new={index === 3 || undefined}
                className="farm-product flex h-13 items-center gap-3"
              >
                <span className="w-0 grow truncate">{product.name}</span>
                <span className="text-sm whitespace-nowrap tabular-nums">
                  {product.price}
                </span>
                <span
                  data-pressed={scene.pressed === index || undefined}
                  className="farm-add grid size-8 shrink-0 place-items-center rounded-full"
                >
                  <Plus aria-hidden className="size-4" />
                </span>
              </li>
            ) : null,
          )}
        </ul>
      </div>
    </div>
  );
}
