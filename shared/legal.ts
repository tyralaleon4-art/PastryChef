// Fill in the address to publish the documents: registration then requires acceptance.
// Raise the version whenever the wording changes.
export const termsVersion = "1.0";
export const seller = {
  name: "Leon Tyrała",
  address: "Włochy 5c, 28-400 Pińczów",
  nip: "",
  email: "kontakt@pastrypro.pl",
};
export const legalReady = () => !!seller.address.trim();
