
const URL = "http://localhost:5000/submission/sudmitted";

const TOTAL_REQUESTS = 10000;

const USER_IDS = [2, 3];

async function sendRequest(index:any) {
  const userId = USER_IDS[index % USER_IDS.length];

  const start = performance.now();

  try {
    const response = await fetch(URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        user_id: userId,
        exercise_id: 1,
        submitted_sql: "SELECT * FROM employees;",
      }),
    });

    const duration = performance.now() - start;

    return {
      request: index + 1,
      userId,
      status: response.status,
      duration: duration.toFixed(2) + " ms",
      success: response.ok,
      body: await response.text(),
    };

  } catch (error:any) {
    return {
      request: index + 1,
      userId,
      success: false,
      error: error.message,
    };
  }
}

async function runTest() {
  console.log("Sending 100 concurrent requests...");

  const start = performance.now();

  const results = await Promise.all(
    Array.from(
      { length: TOTAL_REQUESTS },
      (_, index) => sendRequest(index)
    )
  );

  const totalTime = performance.now() - start;

  console.log("\n========== RESULTS ==========");

  console.log("Total requests:", results.length);
  console.log("Successful:", results.filter(r => r.success).length);
  console.log("Failed:", results.filter(r => !r.success).length);

  console.log("Total time:", totalTime.toFixed(2), "ms");

  console.table(results);
}

runTest();
