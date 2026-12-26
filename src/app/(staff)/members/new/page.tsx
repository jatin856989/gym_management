import { addMemberAction } from "../../../../server/actions";
import { ActionForm } from "../../../form";
export default function NewMember() {
  return <div className="max-w-md"><h1 className="mb-4">Add member</h1><ActionForm action={addMemberAction} submit="Add member" fields={[{ name: "name", label: "Name" }, { name: "phone", label: "Mobile number", inputMode: "tel" }, { name: "ref", label: "Friend's referral code, if any" }]}>
    <label className="flex gap-2 text-sm"><input type="checkbox" name="optIn" /> The member agrees to WhatsApp messages</label></ActionForm></div>;
}
