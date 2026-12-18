class Twitter {
public:
    Twitter() = default;

    void postTweet(int userId, int tweetId) {
        auto& pq = tweets[userId];
        if (static_cast<int>(pq.size()) == LIMIT) {
            pq.pop();
        }
        pq.emplace(++tweetUuid, tweetId);
    }

    vector<int> getNewsFeed(int userId) {
        MinHeap tweetList;
        auto pushUserTweets = [&](int uid) {
            auto it = tweets.find(uid);
            if (it == tweets.end()) return;
            auto pq = it->second;
            while (!pq.empty()) {
                const auto& tweet = pq.top();
                if (static_cast<int>(tweetList.size()) < LIMIT) {
                    tweetList.push(tweet);
                } else if (tweetList.top() < tweet) {
                    tweetList.pop();
                    tweetList.push(tweet);
                }
                pq.pop();
            }
        };

        pushUserTweets(userId);
        if (auto it = followingList.find(userId); it != followingList.end()) {
            for (int followee : it->second) {
                if (followee != userId) {
                    pushUserTweets(followee);
                }
            }
        }

        vector<int> ans(tweetList.size());
        for (int i = static_cast<int>(tweetList.size()) - 1; i >= 0; --i) {
            ans[i] = tweetList.top().second;
            tweetList.pop();
        }
        return ans;
    }

    void follow(int followerId, int followeeId) {
        followingList[followerId].insert(followeeId);
    }

    void unfollow(int followerId, int followeeId) {
        if (auto it = followingList.find(followerId); it != followingList.end()) {
            it->second.erase(followeeId);
        }
    }

private:
    using Tweet = pair<int, int>; // {timestamp, tweetId}
    using MinHeap = priority_queue<Tweet, vector<Tweet>, greater<Tweet>>;

    static constexpr int LIMIT = 10;
    int tweetUuid = 0;
    unordered_map<int, unordered_set<int>> followingList;
    unordered_map<int, MinHeap> tweets;
};
