// Chỉ sửa chữ ở đây và thay 7 ảnh PNG trong assets, không cần đụng vào logic game.
export const INTRO = {
  kicker: "Đêm 24 tháng 12",
  title: "Đêm Giáng Sinh Thất Lạc",
  text: `Đêm 24/12, gió mùa thổi qua từng kẽ lá thông, mang theo cái lạnh đến tê buốt cả bàn tay. Khi ánh đèn trong khu phố đã tắt dần, chỉ còn mình Phong đứng dưới bầu trời đầy tuyết, ngẩng lên và khẽ gửi đi một điều ước duy nhất cho đêm Giáng Sinh: "Ông ơi, nếu đêm nay thật sự có phép màu, cháu chỉ ước mình có thể quay lại với người ấy... để được làm lại từ đầu, và thương nhau kỹ hơn ngày xưa."

Bất chợt, tiếng chuông bạc vang lên giữa màn sương trắng. Xe trượt tuyết của ông già Noel dừng lại ngay phía trên khoảng sân, phủ đầy tuyết lạnh. Ông khẽ thở dài, ánh mắt hiền từ nhưng buồn bã: "Phong ạ, ta đã đi qua biết bao mùa đông, tặng không biết bao nhiêu món quà. Nhưng có một điều ta không thể gói trong giấy đỏ... đó là quay ngược thời gian để sửa lại một mối duyên đã lỡ. Điều cháu ước, ta không làm được."

Phong cúi đầu, cảm giác hẫng hụt còn lạnh hơn cả gió đêm. Đúng lúc ấy, cơn bão tuyết quét ngang làm nghiêng hẳn chiếc xe trượt, hất tung hàng chục hộp quà rơi vãi khắp khu rừng tối. Ông già Noel nhìn theo những đốm sáng nhỏ xíu đang chìm dần trong tuyết, rồi quay lại nói với Phong: "Trừ phi... cháu giúp ta tìm lại tất cả những hộp quà thất lạc này trước khi trời sáng. Không ai khác ngoài cháu còn thức lúc này. Hãy gom đủ 44 hộp quà ấy về dưới gốc cây thông. Phép màu không tự nhiên đến đâu, nhưng nếu cháu đủ kiên trì đi hết đêm nay, biết đâu ông trời cũng sẽ nghe thấy."`,
  button: "Bắt đầu hành trình",
};

export const INTERLUDES = [
  {
    kicker: "Thư ông già Noel gửi Phong",
    title: "Bức thư đầu tiên: Người duy nhất còn thức đêm nay",
    message: `Gửi Phong,
Phong à, ta vừa nhận được 8 hộp quà đầu tiên cháu gửi về.
Đêm nay lạnh thật, và đoạn đường phía trước vẫn còn rất dài. Nhưng cháu biết không, phần khó nhất của mọi hành trình không phải là những chướng ngại ở phía sau, mà là khoảnh khắc một người quyết định bước ra khỏi sự do dự để bắt đầu đi tìm điều mình thương.
Cháu đã làm được điều đó rồi. Tuyết vẫn rơi dày lắm, nhưng ta nghe như tiếng chuông trên xe trượt vừa ngân lên ấm hơn một chút. Cứ bước tiếp đi nhé, chưa ai biết phép màu nằm sau khúc quanh nào đâu.
Thân mến, Ông già Noel.`,
    images: ["assets/interlude-1.png"],
    alt: "Phong ngồi trên tảng đá giữa rừng tuyết, bên chiếc đèn lồng, mắt tròn xoe đọc thư của ông già Noel",
    button: "Tiếp tục",
  },
  {
    kicker: "Thư ông già Noel gửi Phong",
    title: "Bức thư thứ hai: Kẻ không lùi bước trước gió",
    message: `Gửi người không lùi bước trước gió tuyết,
11 hộp quà giữa những cột gió tuyết lạnh buốt, thật không thể tin nổi là cháu đã vượt qua hết tất cả khó khăn ấy mà không bỏ lại một hộp nào!
Nhìn cách cháu nương theo luồng gió, đẩy thùng gỗ và băng qua cây cầu băng mỏng, ta bỗng nhớ tới rất nhiều câu chuyện cũ. Có những điều tưởng chừng đã bị cơn bão thổi bay đi thật xa, tưởng như chẳng thể nào với tới nữa. Nhưng hóa ra, chỉ cần một người không chịu buông tay và đủ kiên nhẫn chờ đúng nhịp, gió rồi cũng sẽ đổi chiều để đẩy họ về phía trước.
Giữ vững tinh thần nhé, Phong. Ta thấy hy vọng đêm nay không còn mong manh như lúc đầu nữa rồi.
Người bạn già vẫn dõi theo cháu từ trên cao, Ông già Noel.`,
    images: ["assets/interlude-2.png"],
    alt: "Phong ngồi trên tảng đá giữa bão tuyết, khăn quàng bay trong gió, đọc thư bên chiếc đèn lồng",
    button: "Tiếp tục",
  },
  {
    kicker: "Thư ông già Noel gửi Phong",
    title: "Bức thư thứ ba: Giữ vững đà trên mặt băng",
    message: `Gửi chàng trai kiên nhẫn của đêm 24,
Thêm 5 hộp quà từ giữa mặt hồ băng trơn trượt đã về nằm gọn trong túi của ta.
Đi trên băng khó lắm, chỉ cần chệch một nhịp là mất đà ngay. Vậy mà cháu vẫn đủ bình tĩnh để giữ hướng, vẫn biết cách xếp từng chiếc thùng làm bậc thang bước tới những chỗ cao hơn. Cháu thấy không? Chuyện tình cảm cũng giống vậy thôi, những mảnh vỡ cũ không tự liền lại trong một cái chớp mắt, nhưng nếu có người chịu đặt lại từng mảnh nhỏ bằng sự chân thành, mọi thứ đều có thể bắt đầu lại.
Chỉ còn hai chặng nữa là trời sáng. Ta thực sự đang mong chờ khoảnh khắc cháu đứng dưới gốc cây thông đấy.
Tự hào về cháu, Ông già Noel.`,
    images: ["assets/interlude-3.png"],
    alt: "Phong nước mắt lưng tròng ngồi bên vực sâu cạnh cây cầu treo phủ tuyết, đọc thư",
    button: "Tiếp tục",
  },
  {
    kicker: "Thư ông già Noel gửi Phong",
    title: "Bức thư thứ tư: Người xứng đáng với phép màu",
    message: `Gửi người xứng đáng với một phép màu,
Mười hộp quà nữa. Mặt hồ băng nứt ra ngay dưới chân, gió ngang rít qua từng bức tường đá, vậy mà cháu vẫn đi tới tận đây và không quay về tay không.
Thật lòng mà nói, lúc đầu ta đã nghĩ điều ước của cháu là không thể. Nhưng nhìn chặng đường cháu vừa đi qua suốt đêm nay, một mình giữa khu rừng lạnh giá, gom từng hộp quà nhỏ một, chính ta cũng bắt đầu tin vào phép màu rồi, Phong ạ.
Chặng cuối cùng ở ngay phía trước. Cây thông Giáng Sinh đang chờ ánh đèn đầu tiên của bình minh. Hãy mang nốt những hộp quà còn lại về đây. Lần này, ta hứa sẽ trao tận tay câu trả lời cho điều ước của cháu.
Với sự trân trọng, Ông già Noel.`,
    images: ["assets/interlude-4.png"],
    alt: "Phong đứng trên mỏm đá tuyết, ánh mắt quyết tâm hướng về đỉnh núi cao có ngôi sao sáng, tay cầm lá thư",
    button: "Tiếp tục",
  },
];

// Đoạn kết: thư cuối kèm 3 ảnh, rồi câu hỏi Có / Không.
// Dán link của bạn vào yesLink — nút "Mở món quà" sau khi bấm "Có" sẽ trỏ tới đó.
export const FINAL = {
  kicker: "Lời nhắn cuối cùng",
  title: "Đêm Giáng Sinh Thất Lạc - Đã tìm lại tất cả!",
  images: ["assets/final-1.png", "assets/final-2.png", "assets/final-3.png"],
  alt: "Phong và ông già Noel dưới gốc cây thông Giáng Sinh",
  letter: `Gửi cậu, người đã đọc những dòng này ở cuối khu rừng tuyết.
Tất cả 44 hộp quà đều đã về đủ dưới gốc cây thông Giáng Sinh. Trước khi trời sáng, Phong đã đi qua từng cơn gió ngược, từng mặt hồ trơn trượt và những nhịp cầu băng nứt vỡ, không phải để đòi ta một món quà cho bản thân, mà chỉ để xin ta một cơ hội duy nhất: được quay lại bên cậu.
Cậu ấy nói rằng có thể ngày trước còn nhiều vụng về, còn những lời chưa kịp nói trọn, nhưng đêm nay cậu ấy đã chứng minh rằng mình thật sự muốn trân trọng và giữ lấy cậu lần nữa.
Phong đã đi hết phần đường của cậu ấy rồi. Phép màu của ta chỉ có thể dẫn tới gốc cây thông này thôi, còn đoạn kết đẹp nhất của đêm Giáng Sinh năm nay, ta xin gửi lại để cậu tự tay viết tiếp.
Cậu có đồng ý cho Phong một cơ hội để quay lại bên nhau không?`,
  yesButton: "Có",
  noButton: "Không",
  yesBlessing: "Chúc cậu và Phong một đêm Giáng Sinh thật ấm áp — và thật nhiều mùa đông nữa để thương nhau kỹ hơn ngày xưa.",
  giftLabel: "Mở món quà",
  replayButton: "Chơi lại",
  yesLink: "https://facebook.com/phong2k6",
};

// Chữ dùng chung khi khung truyện cần báo lỗi hoặc thiếu dữ liệu.
export const SCENE_TEXT = {
  fallbackTitle: "Hành trình tiếp tục",
  fallbackAlt: "Ảnh minh họa Giáng Sinh",
  imageError: "Không tải được ảnh trong thư mục assets. Hãy kiểm tra lại tên tệp.",
};

export function validateStory() {
  if (!INTRO.text || !INTRO.title || !INTRO.button || !INTRO.kicker) throw new Error("Intro is missing a kicker, title, message or button");
  if (INTERLUDES.length !== 4 || INTERLUDES.some(x => !x.kicker || !x.title || !x.message || !x.button || x.images.length !== 1)) {
    throw new Error("Need exactly four interludes, each with a kicker and one image");
  }
  if (!FINAL.letter || !FINAL.kicker || FINAL.images.length !== 3) throw new Error("The ending needs three images, a kicker and a letter");
  for (const key of ["yesButton", "noButton", "yesBlessing", "giftLabel", "replayButton", "yesLink"]) {
    if (!FINAL[key]) throw new Error("The ending is missing " + key);
  }
  return [...INTERLUDES.flatMap(x => x.images), ...FINAL.images];
}
