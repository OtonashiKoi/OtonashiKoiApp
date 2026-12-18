"use strict";

function habitatCardImages(itemId) {
  const path = "https://otonashikoi.org/uploads/monster-card-habitats/v1/" + encodeURIComponent(itemId);
  return { imageUrl: path + ".webp", imageThumbnailUrl: path + "-thumb.webp" };
}

module.exports = { habitatCardImages };
