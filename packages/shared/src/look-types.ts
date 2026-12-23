export type ProductOffer = {
  id: string;
  url: string;
  price: string;
  currency: string;
  retailerId: string;
  imageUrl?: string;
};

export type ProductTag = {
  id: string;
  x: number;
  y: number;
  name: string;
  brand: string;
  price: string;
  currency: string;
  url: string;
  retailerId: string;
  offers?: ProductOffer[];
  wornUrl?: string;
  wornRetailerId?: string;
  styleId?: string;
  /** Optional fit / sizing note. Absent or null when the creator left it blank. */
  fitNote?: string | null;
};
