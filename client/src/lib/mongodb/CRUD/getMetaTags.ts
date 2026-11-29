import connectToDb from "../connectToDb";
import { getLocalMetaTags, isLocalData } from "@/lib/local-data";

export default async function getMetaTags() {
  if (isLocalData()) return getLocalMetaTags();

  const { db } = await connectToDb();

  const metaTagsArray = await db
    .collection("MetaTags")
    .find({})
    .sort({ title: 1 })
    .toArray();

  return metaTagsArray.map((metaTag) => ({
    id: metaTag._id.toString(),
    title: metaTag.title,
  }));
}
