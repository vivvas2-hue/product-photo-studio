const OpenAI = require("openai");

const INSTRUCTION = `첨부된 레퍼런스 사진을 보고, 새로운 배경을 만들 때 기준으로 삼을 "공간 묘사"를 한국어로 4~7문장으로 작성해줘.

- 전체 톤/분위기/조명과, 벽·바닥·천장·창문 같은 건축 구조만 묘사한다.
- 레퍼런스 사진 속 구체적인 대형 소품(가구, 조명 등)은 그대로 옮기지 말고, 대신 그 톤에 어울리는 "새로운 소품"을 구체적으로 지정해서 적어줘 (예: 어떤 형태/색의 조명, 어떤 색의 러그 등). 막연하게 "소품이 있다" 정도로 쓰지 말고 구체적인 종류·색·위치까지 못박아서 적는다.
- 이 묘사는 이후 여러 장의 사진을 각각 독립적으로 만들 때마다 매번 동일하게 재사용된다. 즉 이 텍스트만 보고도 매번 같은 소품, 같은 톤, 같은 구조의 공간이 재현되어야 한다.
- 사람, 텍스트, 워터마크는 언급하지 않는다.`;

async function analyzeReferenceSpace(referencePhoto) {
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

  const completion = await client.chat.completions.create({
    model: "gpt-4.1-mini",
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: INSTRUCTION },
          {
            type: "image_url",
            image_url: {
              url: `data:${referencePhoto.mimetype};base64,${referencePhoto.buffer.toString("base64")}`,
            },
          },
        ],
      },
    ],
  });

  return completion.choices[0].message.content.trim();
}

module.exports = { analyzeReferenceSpace };
