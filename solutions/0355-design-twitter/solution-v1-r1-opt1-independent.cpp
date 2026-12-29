class Twitter {
public:
    Twitter() {
        tweetUuid =0;
    }

    void postTweet(int userId, int tweetId) {
        ++tweetUuid;
        priority_queue<pair<int, int>, vector<pair<int,int>>, greater<>> tweetByUser;
        auto itr = tweets.find(userId);
        if (itr != tweets.end())
            tweetByUser = tweets[userId];
        if (tweetByUser.size() == LIMIT)
            tweetByUser.pop();
        tweetByUser.emplace(tweetUuid,tweetId);
        tweets[userId] = tweetByUser;
    }

    vector<int> getNewsFeed(int userId) {
        unordered_set<int> followeeSet;
        if (followingList.count(userId)) {
            followeeSet = followingList[userId];
        } 
        followeeSet.insert(userId);
        priority_queue<pair<int, int>, vector<pair<int,int>>, greater<>> tweetList;
        for (const auto follower : followeeSet) {
            // cout<<"follower "<<follower<<endl;
            auto itr = tweets.find(follower);
            if (itr != tweets.end()) {
                auto pq = tweets[follower];
                while (!pq.empty()) {
                    auto tweet = pq.top();
                    pq.pop();
                    if (tweetList.size() < LIMIT) {
                        tweetList.push(tweet);
                    } else {
                        if (tweetList.top() < tweet) {
                            tweetList.pop();
                            tweetList.push(tweet);
                        }
                    }
                }
            }
        }

        vector<int> ans(tweetList.size());
        for (int i = tweetList.size() - 1; i >= 0; --i) {
            ans[i] = tweetList.top().second;
            tweetList.pop();
        }
        return ans;
    }

    void follow(int followerId, int followeeId) {
        if (followingList.count(followerId)) {
            auto& temp = followingList[followerId];
            temp.insert(followeeId);
        } else{
            unordered_set<int> temp;
            temp.insert(followeeId);
            followingList[followerId] = temp;
        }

        // cout<<"follow size: "<<followingList[followerId].size()<<endl;
    }

    void unfollow(int followerId, int followeeId) {
        if (followingList.count(followerId)) {
            auto& temp = followingList[followerId];
            temp.erase(followeeId);
        }
    }

private:
    unordered_map<int, unordered_set<int>> followingList;
    int tweetUuid;
    unordered_map<int, priority_queue<pair<int, int>, vector<pair<int,int>>, greater<>>> tweets;
    static const int LIMIT = 10;
};

/**
 * Your Twitter object will be instantiated and called as such:
 * Twitter* obj = new Twitter();
 * obj->postTweet(userId,tweetId);
 * vector<int> param_2 = obj->getNewsFeed(userId);
 * obj->follow(followerId,followeeId);
 * obj->unfollow(followerId,followeeId);
 */