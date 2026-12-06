import { redirect } from "next/navigation";

export default function NewOrderRedirect() {
  redirect("/order");
}
